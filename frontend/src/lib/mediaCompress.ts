export interface CompressedMediaResult {
  dataUrl: string;
  originalBytes: number;
  compressedBytes: number;
  savingsPercent: number;
  mimeType: string;
  kind: "image" | "video";
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Compresses an uploaded image file via Canvas -> WebP (max 1600px, quality 0.78).
 */
export async function compressImageFile(
  file: File,
  maxDim = 1600,
  quality = 0.78
): Promise<CompressedMediaResult> {
  const originalBytes = file.size;
  const bitmapUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = bitmapUrl;
    });

    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable");
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Compression failed"))),
        "image/webp",
        quality
      );
    });

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });

    const compressedBytes = blob.size;
    const savingsPercent = Math.max(
      0,
      Math.round(((originalBytes - compressedBytes) / Math.max(1, originalBytes)) * 100)
    );

    return {
      dataUrl,
      originalBytes,
      compressedBytes,
      savingsPercent,
      mimeType: "image/webp",
      kind: "image",
    };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

/**
 * Compresses an uploaded video file using MediaRecorder (VP8/WebM @ ~1.2 Mbps)
 * with graceful fallback to object URL if MediaRecorder is unavailable.
 */
export async function compressVideoFile(
  file: File
): Promise<CompressedMediaResult> {
  const originalBytes = file.size;
  const objectUrl = URL.createObjectURL(file);

  if (
    typeof window === "undefined" ||
    typeof MediaRecorder === "undefined" ||
    !HTMLCanvasElement.prototype.captureStream
  ) {
    return {
      dataUrl: objectUrl,
      originalBytes,
      compressedBytes: originalBytes,
      savingsPercent: 0,
      mimeType: file.type || "video/mp4",
      kind: "video",
    };
  }

  try {
    const video = document.createElement("video");
    video.src = objectUrl;
    video.muted = true;
    video.playsInline = true;

    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error("Video load error"));
    });

    const scale = Math.min(1, 1280 / Math.max(video.videoWidth || 1280, video.videoHeight || 720));
    const width = Math.max(2, Math.round((video.videoWidth || 1280) * scale));
    const height = Math.max(2, Math.round((video.videoHeight || 720) * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable");

    const stream = canvas.captureStream(24);
    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : "video/webm";

    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 1_200_000,
    });

    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };

    const done = new Promise<Blob>((resolve) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: "video/webm" }));
    });

    recorder.start();
    await video.play();

    // Cap real-time transcoding pass to 12s for snappy admin UX
    const maxMs = Math.min(12000, (video.duration || 6) * 1000);
    const start = performance.now();
    const draw = () => {
      if (video.paused || video.ended || performance.now() - start >= maxMs) {
        video.pause();
        recorder.stop();
        return;
      }
      ctx.drawImage(video, 0, 0, width, height);
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);

    const compressedBlob = await done;
    const compressedUrl = URL.createObjectURL(compressedBlob);
    const compressedBytes = compressedBlob.size;
    const savingsPercent = Math.max(
      0,
      Math.round(((originalBytes - compressedBytes) / Math.max(1, originalBytes)) * 100)
    );

    return {
      dataUrl: compressedUrl,
      originalBytes,
      compressedBytes,
      savingsPercent,
      mimeType: "video/webm",
      kind: "video",
    };
  } catch {
    return {
      dataUrl: objectUrl,
      originalBytes,
      compressedBytes: originalBytes,
      savingsPercent: 0,
      mimeType: file.type || "video/mp4",
      kind: "video",
    };
  }
}

export interface PreparedUploadPayload {
  filename: string;
  dataBase64: string;
  originalBytes: number;
  compressedBytes: number;
  savingsPercent: number;
  compressed: boolean;
}

/**
 * Prepares a File for `/api/admin/upload`, automatically compressing images to WebP
 * (max 1600px, quality 0.78) when `compressImages` is enabled.
 */
export async function prepareUploadPayload(
  file: File,
  compressImages = true,
  maxDim = 1600,
  quality = 0.78
): Promise<PreparedUploadPayload> {
  const isCompressibleImage =
    compressImages &&
    file.type.startsWith("image/") &&
    !/svg\+xml|gif/i.test(file.type);

  if (isCompressibleImage) {
    try {
      const res = await compressImageFile(file, maxDim, quality);
      if (res.compressedBytes > 0 && res.compressedBytes < file.size) {
        const baseName = file.name.replace(/\.[^.]+$/, "");
        return {
          filename: `${baseName || "image"}.webp`,
          dataBase64: res.dataUrl,
          originalBytes: res.originalBytes,
          compressedBytes: res.compressedBytes,
          savingsPercent: res.savingsPercent,
          compressed: true,
        };
      }
    } catch {
      // Fallback cleanly to original file bytes if Canvas compression fails
    }
  }

  const dataBase64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("File read failed"));
    reader.readAsDataURL(file);
  });

  return {
    filename: file.name,
    dataBase64,
    originalBytes: file.size,
    compressedBytes: file.size,
    savingsPercent: 0,
    compressed: false,
  };
}
