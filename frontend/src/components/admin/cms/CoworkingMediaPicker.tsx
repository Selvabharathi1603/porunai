"use client";
import {staffFetch} from '../staffFetch';

import { API_BASE_URL } from "@/lib/api";
import React, { useRef, useState } from "react";
import { Image as ImageIcon, Loader2, Trash2, Upload, Video, X } from "lucide-react";
import { useToast } from "@/components/shared/ToastContext";
import { formatBytes, prepareUploadPayload } from "@/lib/mediaCompress";

const API_BASE = API_BASE_URL;

export interface MediaAssetItem {
  name: string;
  url: string;
  size: number;
  type: "image" | "video";
  source: "built-in" | "uploaded";
}

interface CoworkingMediaPickerProps {
  label: string;
  value: string;
  accept?: "image" | "video" | "both";
  mediaLibrary: MediaAssetItem[];
  onChange: (url: string) => void;
  onMediaUploaded?: () => void;
}

export default function CoworkingMediaPicker({
  label,
  value,
  accept = "image",
  mediaLibrary,
  onChange,
  onMediaUploaded,
}: CoworkingMediaPickerProps) {
  const { showToast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [autoCompress, setAutoCompress] = useState(true);
  const [lastStats, setLastStats] = useState<string | null>(null);

  const acceptStr =
    accept === "video"
      ? "video/mp4,video/webm"
      : accept === "both"
      ? "image/jpeg,image/png,image/webp,image/avif,video/mp4,video/webm"
      : "image/jpeg,image/png,image/webp,image/avif";

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 45 * 1024 * 1024) {
      showToast("File is too large. Please keep uploads under 45 MB.", "error");
      return;
    }

    setUploading(true);
    try {
      const prepared = await prepareUploadPayload(file, autoCompress);
      const res = await staffFetch(`${API_BASE}/api/admin/upload`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: prepared.filename,
          mimeType: prepared.compressed ? "image/webp" : file.type,
          dataBase64: prepared.dataBase64,
        }),
      });
      const out = await res.json();
      if (!res.ok || !out.url) {
        showToast(out.error || "Upload failed.", "error");
        return;
      }
      onChange(out.url);
      onMediaUploaded?.();
      if (prepared.compressed) {
        const msg = `Compressed ${formatBytes(prepared.originalBytes)} → ${formatBytes(prepared.compressedBytes)} (${prepared.savingsPercent}% smaller)`;
        setLastStats(msg);
        showToast("Image compressed & uploaded!", "success", msg);
      } else {
        setLastStats(`Uploaded ${formatBytes(prepared.originalBytes)}`);
        showToast("Media uploaded and attached.", "success");
      }
    } catch {
      showToast("Failed to upload media file.", "error");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const filteredLibrary = mediaLibrary.filter((m) =>
    accept === "both" ? true : m.type === accept
  );

  const isVideo = /\.(mp4|webm)$/i.test(value || "");

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-white/80">{label}</span>
        <div className="flex flex-wrap items-center gap-2">
          {accept !== "video" && (
            <label className="inline-flex items-center gap-1 text-[10px] text-[#ADC6BC] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoCompress}
                onChange={(e) => setAutoCompress(e.target.checked)}
                className="accent-[#F5C724] h-3 w-3"
              />
              <span>Auto-Compress</span>
            </label>
          )}
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="inline-flex items-center gap-1 rounded-lg border border-[#F5C724]/45 bg-[#122B21] px-2.5 py-1 text-[11px] font-bold text-[#F5C724] hover:bg-[#17362A] cursor-pointer"
          >
            {uploading ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Upload className="h-3 w-3" />
            )}
            <span>{uploading ? "Uploading..." : "Upload"}</span>
          </button>

          <button
            type="button"
            onClick={() => setLibraryOpen(true)}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#0B1B14] px-2.5 py-1 text-[11px] font-semibold text-white/85 hover:border-[#F5C724]/60 cursor-pointer"
          >
            {accept === "video" ? <Video className="h-3 w-3" /> : <ImageIcon className="h-3 w-3" />}
            <span>Library</span>
          </button>

          {value ? (
            <button
              type="button"
              onClick={() => onChange("")}
              aria-label={`Remove ${label}`}
              className="inline-flex items-center justify-center rounded-lg border border-white/15 bg-[#0B1B14] p-1 text-white/65 hover:text-[#F5C724] cursor-pointer"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          ) : null}
        </div>
      </div>
      {lastStats && (
        <p className="text-[10px] text-emerald-300 font-medium">{lastStats}</p>
      )}

      <input
        ref={fileRef}
        type="file"
        accept={acceptStr}
        onChange={handleFileChange}
        className="hidden"
      />

      {value ? (
        <div className="relative h-24 w-full overflow-hidden rounded-xl border border-white/12 bg-[#0B1B14]">
          {isVideo ? (
            <video src={value} muted className="h-full w-full object-cover" />
          ) : (
            <img src={value} alt={label} className="h-full w-full object-cover" />
          )}
          <span className="absolute bottom-1.5 left-2 rounded bg-[#0B1B14]/85 px-2 py-0.5 text-[10px] text-white/85 truncate max-w-[90%]">
            {value}
          </span>
        </div>
      ) : (
        <div className="flex h-16 items-center justify-center rounded-xl border border-dashed border-white/15 bg-[#0B1B14]/50 text-[11px] text-white/55">
          No media selected
        </div>
      )}

      {libraryOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLibraryOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1B14]/85 backdrop-blur-md p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[80vh] flex flex-col rounded-2xl border border-[#F5C724]/40 bg-[#122B21] p-5 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <h4 className="text-sm font-bold">Select Media from Library</h4>
              <button
                type="button"
                onClick={() => setLibraryOpen(false)}
                className="rounded-lg p-1 text-white/70 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 overflow-y-auto pr-1">
              {filteredLibrary.map((item) => (
                <button
                  key={item.url}
                  type="button"
                  onClick={() => {
                    onChange(item.url);
                    setLibraryOpen(false);
                  }}
                  className={`group overflow-hidden rounded-xl border text-left transition cursor-pointer ${
                    value === item.url
                      ? "border-[#F5C724] ring-1 ring-[#F5C724]"
                      : "border-white/12 bg-[#0B1B14] hover:border-[#F5C724]/60"
                  }`}
                >
                  <div className="h-24 w-full overflow-hidden bg-[#0B1B14]">
                    {item.type === "video" ? (
                      <video src={item.url} muted className="h-full w-full object-cover" />
                    ) : (
                      <img src={item.url} alt={item.name} className="h-full w-full object-cover" />
                    )}
                  </div>
                  <p className="p-2 text-[11px] font-medium text-white/85 truncate">{item.name}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
