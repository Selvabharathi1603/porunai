"use client";
import {staffFetch} from '../staffFetch';

import React, { useRef, useState } from "react";
import { API_BASE_URL } from "@/lib/api";
import { CafeMediaItem } from "@/types/cafeCms";
import { useToast } from "@/components/shared/ToastContext";

interface CafeMediaPickerProps {
  label: string;
  value: string;
  sectionTag?: string;
  mediaLibrary: CafeMediaItem[];
  onChange: (url: string) => void;
  onMediaChanged?: () => void;
  altValue?: string;
  onAltChange?: (alt: string) => void;
  altLabel?: string;
  focalX?: number;
  focalY?: number;
  onFocalChange?: (x: number, y: number) => void;
}

export default function CafeMediaPicker({
  label,
  value,
  sectionTag = "general",
  mediaLibrary,
  onChange,
  onMediaChanged,
  altValue,
  onAltChange,
  altLabel = "Alt Text",
  focalX,
  focalY,
  onFocalChange,
}: CafeMediaPickerProps) {
  const { showToast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [lastFile, setLastFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [librarySearch, setLibrarySearch] = useState("");
  const [deletingUrl, setDeletingUrl] = useState<string | null>(null);
  const [usageWarning, setUsageWarning] = useState<{
    url: string;
    references: Array<{ location: string; label: string }>;
  } | null>(null);

  const uploadFile = async (file: File) => {
    setLastFile(file);
    setUploadError(null);
    if (file.size > 25 * 1024 * 1024) {
      const msg = "File exceeds 25 MB limit.";
      setUploadError(msg);
      showToast(msg, "error");
      return;
    }

    setUploading(true);
    setProgress(25);
    try {
      const dataBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Could not read file"));
        reader.readAsDataURL(file);
      });
      setProgress(60);

      const res = await staffFetch(`${API_BASE_URL}/api/admin/cafe/media/upload`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: file.name,
          dataBase64,
          section: sectionTag,
          altText: altValue || label,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || "Upload failed");
      }
      setProgress(100);
      onChange(json.url);
      onMediaChanged?.();
      showToast(json.deduplicated ? "Reused existing matching image." : "Image uploaded.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Upload failed";
      setUploadError(msg);
      showToast(msg, "error");
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteAsset = async (url: string, force = false) => {
    setDeletingUrl(url);
    try {
      const res = await staffFetch(
        `${API_BASE_URL}/api/admin/cafe/media?url=${encodeURIComponent(url)}${force ? "&force=1" : ""}`,
        { method: "DELETE", credentials: "include" }
      );
      const data = await res.json().catch(() => ({}));
      if (res.status === 409 && data.references) {
        setUsageWarning({ url, references: data.references });
        return;
      }
      if (!res.ok) {
        showToast(data.error || "Unable to delete media.", "error");
        return;
      }
      if (value === url) onChange("");
      setUsageWarning(null);
      onMediaChanged?.();
      showToast("Media deleted.");
    } catch {
      showToast("Failed to delete media.", "error");
    } finally {
      setDeletingUrl(null);
    }
  };

  const filteredLibrary = mediaLibrary.filter((item) => {
    const q = librarySearch.trim().toLowerCase();
    if (!q) return true;
    return (
      item.filename.toLowerCase().includes(q) ||
      (item.sectionTag || "").toLowerCase().includes(q) ||
      (item.altText || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-2 rounded-2xl border border-white/12 bg-[#0B1B14]/70 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-white/80">
          {label}
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            className="rounded-xl bg-[#F5C724] hover:bg-[#fed93c] px-3 py-1.5 text-[11px] font-bold text-[#122B21] cursor-pointer disabled:opacity-60"
          >
            {uploading ? "Uploading..." : "Upload Image"}
          </button>
          <button
            type="button"
            onClick={() => setLibraryOpen((v) => !v)}
            className="rounded-xl border border-white/20 bg-[#122B21] hover:border-[#F5C724]/50 px-3 py-1.5 text-[11px] font-semibold text-white cursor-pointer"
          >
            {libraryOpen ? "Close Library" : "Browse Library"}
          </button>
          {value && (
            <button
              type="button"
              onClick={() => onChange("")}
              className="rounded-xl border border-red-400/35 px-2.5 py-1.5 text-[11px] font-semibold text-red-200 hover:bg-red-500/15 cursor-pointer"
            >
              Remove
            </button>
          )}
        </div>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void uploadFile(f);
        }}
        className="hidden"
      />

      {uploading && (
        <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
          <div className="h-full bg-[#F5C724] transition-all duration-150" style={{ width: `${progress}%` }} />
        </div>
      )}

      {uploadError && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-red-400/35 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-200">
          <span>{uploadError}</span>
          {lastFile && (
            <button
              type="button"
              onClick={() => void uploadFile(lastFile)}
              className="font-bold text-[#F5C724] cursor-pointer"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {value ? (
        <div className="relative h-24 w-full overflow-hidden rounded-xl border border-white/12 bg-[#07130e]">
          <img src={value} alt={altValue || label} className="h-full w-full object-contain" />
          <span className="absolute bottom-1 left-2 rounded bg-[#0B1B14]/85 px-2 py-0.5 text-[10px] text-white/80 truncate max-w-[90%]">
            {value}
          </span>
        </div>
      ) : (
        <div className="flex h-16 items-center justify-center rounded-xl border border-dashed border-white/15 text-[11px] text-white/50">
          No image selected
        </div>
      )}

      {onAltChange && (
        <label className="block space-y-1">
          <span className="text-[11px] text-white/65">{altLabel}</span>
          <input
            type="text"
            value={altValue || ""}
            onChange={(e) => onAltChange(e.target.value)}
            placeholder="Accessible image description"
            className="w-full rounded-xl border border-white/15 bg-[#0B1B14] px-3 py-1.5 text-xs text-white focus:border-[#F5C724] focus:outline-none"
          />
        </label>
      )}

      {onFocalChange && (
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1">
            <span className="text-[10px] text-white/60">Focal X ({focalX ?? 50}%)</span>
            <input
              type="range"
              min={0}
              max={100}
              value={focalX ?? 50}
              onChange={(e) => onFocalChange(Number(e.target.value), focalY ?? 50)}
              className="w-full accent-[#F5C724]"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[10px] text-white/60">Focal Y ({focalY ?? 50}%)</span>
            <input
              type="range"
              min={0}
              max={100}
              value={focalY ?? 50}
              onChange={(e) => onFocalChange(focalX ?? 50, Number(e.target.value))}
              className="w-full accent-[#F5C724]"
            />
          </label>
        </div>
      )}

      {libraryOpen && (
        <div className="rounded-xl border border-white/15 bg-[#081510] p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="text"
              value={librarySearch}
              onChange={(e) => setLibrarySearch(e.target.value)}
              placeholder="Search uploaded café media..."
              className="flex-1 min-w-[160px] rounded-lg border border-white/15 bg-[#0B1B14] px-3 py-1.5 text-xs text-white focus:border-[#F5C724] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setLibraryOpen(false)}
              className="rounded-lg border border-white/15 px-2.5 py-1 text-[11px] text-white/80 cursor-pointer"
            >
              Close
            </button>
          </div>

          {usageWarning && (
            <div className="rounded-xl border border-amber-400/45 bg-amber-500/10 p-2.5 text-[11px] text-amber-100 space-y-1.5">
              <div className="font-semibold">This image is currently in use:</div>
              <ul className="list-disc pl-4 space-y-0.5 text-amber-200/90">
                {usageWarning.references.map((r, i) => (
                  <li key={i}>
                    {r.location}: {r.label}
                  </li>
                ))}
              </ul>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void handleDeleteAsset(usageWarning.url, true)}
                  className="rounded-lg bg-red-500 px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                >
                  Force Delete
                </button>
                <button
                  type="button"
                  onClick={() => setUsageWarning(null)}
                  className="rounded-lg border border-white/20 px-2.5 py-1 text-[11px] text-white/80 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-60 overflow-y-auto pr-1">
            {filteredLibrary.map((asset) => {
              const selected = asset.url === value;
              return (
                <div
                  key={asset.url}
                  className={`rounded-xl border p-1.5 flex flex-col justify-between gap-1.5 ${
                    selected ? "border-[#F5C724] bg-[#122B21]" : "border-white/12 bg-[#0B1B14]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onChange(asset.url);
                      if (onAltChange && asset.altText && !altValue) {
                        onAltChange(asset.altText);
                      }
                      setLibraryOpen(false);
                    }}
                    className="h-16 w-full overflow-hidden rounded-lg bg-[#07130e] cursor-pointer"
                  >
                    <img src={asset.url} alt={asset.altText || asset.filename} className="h-full w-full object-contain" />
                  </button>
                  <div className="flex items-center justify-between gap-1 px-0.5">
                    <span className="text-[10px] text-white/75 truncate">{asset.filename}</span>
                    <button
                      type="button"
                      disabled={deletingUrl === asset.url}
                      onClick={() => void handleDeleteAsset(asset.url, false)}
                      className="text-[10px] font-semibold text-red-300 hover:text-red-200 cursor-pointer shrink-0"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
