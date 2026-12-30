import type { MediaExtractResponse } from "../types/brief.ts";

const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB raw limit before resize
const MAX_AUDIO_BYTES = 6 * 1024 * 1024; // 6 MB audio limit (safe under Vercel limits)
const MAX_IMAGE_DIM = 1600;

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const comma = result.indexOf(",");
      resolve(comma !== -1 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error("Could not read file."));
    reader.readAsDataURL(blob);
  });
}

/**
 * Compresses mobile WhatsApp screenshots to a crisp max-1600px JPEG so uploads
 * stay fast on phone networks and fit comfortably inside serverless limits.
 */
async function compressImageFile(
  file: File
): Promise<{ dataBase64: string; mimeType: string }> {
  if (typeof document === "undefined" || file.type === "image/gif") {
    const b64 = await blobToBase64(file);
    return { dataBase64: b64, mimeType: file.type || "image/png" };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not decode image."));
      el.src = objectUrl;
    });

    const scale = Math.min(
      1,
      MAX_IMAGE_DIM / Math.max(img.naturalWidth || 1, img.naturalHeight || 1)
    );
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return {
        dataBase64: await blobToBase64(file),
        mimeType: file.type || "image/jpeg",
      };
    }
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Image compression failed."))),
        "image/jpeg",
        0.86
      );
    });

    return {
      dataBase64: await blobToBase64(blob),
      mimeType: "image/jpeg",
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function extractTextFromMediaFile(
  file: File | Blob,
  mediaType: "image" | "audio",
  fallbackMimeType?: string
): Promise<MediaExtractResponse> {
  const maxSize = mediaType === "image" ? MAX_IMAGE_BYTES : MAX_AUDIO_BYTES;
  if (file.size > maxSize * 2.5) {
    throw new Error(
      mediaType === "image"
        ? "Image is too large. Please upload a screenshot under 10 MB."
        : "Audio clip is too large. Please upload a voice note under 6 MB."
    );
  }

  let dataBase64: string;
  let mimeType: string;

  if (mediaType === "image" && file instanceof File) {
    const compressed = await compressImageFile(file);
    dataBase64 = compressed.dataBase64;
    mimeType = compressed.mimeType;
  } else {
    if (file.size > MAX_AUDIO_BYTES) {
      throw new Error(
        "Voice note exceeds 6 MB. Try trimming or recording a shorter clip."
      );
    }
    dataBase64 = await blobToBase64(file);
    mimeType =
      file.type ||
      fallbackMimeType ||
      (mediaType === "image" ? "image/png" : "audio/webm");
  }

  // Normalize common mobile MIME types
  if (mediaType === "audio") {
    if (mimeType === "audio/x-m4a" || mimeType === "audio/m4a") {
      mimeType = "audio/mp4";
    } else if (mimeType === "audio/ogg; codecs=opus") {
      mimeType = "audio/ogg";
    } else if (mimeType.startsWith("audio/webm;")) {
      mimeType = "audio/webm";
    } else if (mimeType === "application/ogg") {
      mimeType = "audio/ogg";
    }
  }

  const response = await fetch("/api/extract-media", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      mediaType,
      mimeType,
      dataBase64,
    }),
  });

  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    throw new Error(
      `Media extractor returned non-JSON response (HTTP ${response.status}).`
    );
  }

  const payload = (await response.json()) as Partial<MediaExtractResponse> & {
    error?: string;
  };
  if (!response.ok || !payload.text) {
    throw new Error(
      payload.error || `Could not extract text from ${mediaType}.`
    );
  }

  return {
    text: payload.text,
    mediaType,
    modelUsed: payload.modelUsed || "gemini",
  };
}
