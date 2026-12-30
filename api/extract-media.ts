import { GoogleGenAI } from "@google/genai";

export const config = {
  maxDuration: 45,
};

interface ApiRequestLike {
  method?: string;
  body?: unknown;
}

interface ApiResponseLike {
  status: (code: number) => ApiResponseLike;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
  end: () => void;
}

const IMAGE_MODEL = "gemini-3.5-flash-lite";
const AUDIO_MODEL = "gemini-3.5-transcribe";
const TIMEOUT_MS = 35000;

const ALLOWED_IMAGE_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
]);

const ALLOWED_AUDIO_MIMES = new Set([
  "audio/mp3",
  "audio/mpeg",
  "audio/wav",
  "audio/x-wav",
  "audio/webm",
  "audio/ogg",
  "audio/mp4",
  "audio/aac",
  "audio/flac",
]);

function getApiKey(): string {
  const raw = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";
  return raw.trim().replace(/^["']|["']$/g, "");
}

function withTimeout<T>(promise: Promise<T>, ms: number, msg: string): Promise<T> {
  let handle: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    handle = setTimeout(() => reject(new Error(msg)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (handle) clearTimeout(handle);
  });
}

export default async function handler(
  req: ApiRequestLike,
  res: ApiResponseLike
) {
  if (req.method === "OPTIONS") {
    res.setHeader("Allow", "POST, OPTIONS");
    res.status(204).end();
    return;
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST, OPTIONS");
    res.status(405).json({ error: "Method not allowed. Use POST." });
    return;
  }

  const apiKey = getApiKey();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    res.status(503).json({
      error:
        "GEMINI_API_KEY is not configured. Add it in environment variables to transcribe screenshots and voice notes.",
    });
    return;
  }

  let body: unknown = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      res.status(400).json({ error: "Invalid JSON request body." });
      return;
    }
  }

  const data = (body && typeof body === "object" ? body : {}) as Record<
    string,
    unknown
  >;
  const mediaType =
    data.mediaType === "image" || data.mediaType === "audio"
      ? data.mediaType
      : null;
  const mimeType =
    typeof data.mimeType === "string"
      ? data.mimeType.trim().toLowerCase()
      : "";
  const dataBase64 =
    typeof data.dataBase64 === "string" ? data.dataBase64.trim() : "";

  if (!mediaType || !dataBase64) {
    res.status(400).json({
      error: "Missing mediaType ('image' | 'audio') or base64 file data.",
    });
    return;
  }

  if (dataBase64.length > 9_000_000) {
    res.status(413).json({
      error: "File is too large for serverless extraction. Try a smaller screenshot or shorter audio clip.",
    });
    return;
  }

  if (mediaType === "image" && !ALLOWED_IMAGE_MIMES.has(mimeType)) {
    res.status(400).json({
      error: `Unsupported image type: ${mimeType}. Use PNG, JPEG, WEBP, or GIF.`,
    });
    return;
  }

  const normalizedAudioMime =
    mimeType === "audio/x-wav"
      ? "audio/wav"
      : mimeType === "audio/mp3"
      ? "audio/mpeg"
      : mimeType;

  if (mediaType === "audio" && !ALLOWED_AUDIO_MIMES.has(mimeType)) {
    res.status(400).json({
      error: `Unsupported audio type: ${mimeType}. Use MP3, WAV, OGG, M4A, MP4, AAC, or WEBM.`,
    });
    return;
  }

  try {
    if (mediaType === "image") {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { "User-Agent": "aistudio-build" } },
      });

      const interaction = await withTimeout(
        ai.interactions.create({
          model: IMAGE_MODEL,
          input: [
            {
              type: "image",
              mime_type: mimeType === "image/jpg" ? "image/jpeg" : mimeType,
              data: dataBase64,
            },
            {
              type: "text",
              text: "Extract the client message text visible in this chat/email screenshot verbatim. Preserve exact wording, punctuation, and message breaks. Ignore timestamps, battery icons, phone status bars, and navigation buttons unless part of the message. If multiple chat bubbles appear from the client, output them in chronological order separated by newlines. Do NOT summarize, interpret, or add commentary—return ONLY the extracted message text.",
            },
          ],
          store: false,
        }),
        TIMEOUT_MS,
        "Screenshot text extraction timed out."
      );

      const text = interaction.output_text?.trim() || "";
      if (!text) {
        res.status(422).json({
          error: "No readable client message text was found in this screenshot.",
        });
        return;
      }

      res.status(200).json({ text, mediaType: "image", modelUsed: IMAGE_MODEL });
      return;
    }

    // Audio transcription via gemini-3.5-transcribe on v1beta
    const audioAi = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });

    let text = "";
    let modelUsed = AUDIO_MODEL;

    try {
      const interaction = await withTimeout(
        audioAi.interactions.create({
          model: AUDIO_MODEL,
          input: [
            {
              type: "audio",
              data: dataBase64,
              mime_type: normalizedAudioMime,
            },
            {
              type: "text",
              text: "Transcribe this client voice note accurately and verbatim. Return only the spoken words without commentary.",
            },
          ],
          store: false,
        }),
        TIMEOUT_MS,
        "Voice note transcription timed out."
      );
      text = interaction.output_text?.trim() || "";
    } catch (audioErr) {
      // Fallback to gemini-3.5-flash-lite multimodal audio if transcribe model unavailable on this key
      console.warn(
        "[BriefReady api/extract-media] transcribe fallback:",
        audioErr instanceof Error ? audioErr.message : audioErr
      );
      modelUsed = IMAGE_MODEL;
      const fallbackAi = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { "User-Agent": "aistudio-build" } },
      });
      const interaction = await withTimeout(
        fallbackAi.interactions.create({
          model: IMAGE_MODEL,
          input: [
            {
              type: "audio",
              data: dataBase64,
              mime_type: normalizedAudioMime,
            },
            {
              type: "text",
              text: "Transcribe this client voice note accurately and verbatim. Return only the spoken words without commentary.",
            },
          ],
          store: false,
        }),
        TIMEOUT_MS,
        "Voice note transcription timed out."
      );
      text = interaction.output_text?.trim() || "";
    }

    if (!text) {
      res.status(422).json({
        error: "Could not detect speech in this voice note.",
      });
      return;
    }

    res.status(200).json({ text, mediaType: "audio", modelUsed });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Media extraction failed.";
    console.error("[BriefReady api/extract-media] Error:", message);
    res.status(502).json({ error: message.slice(0, 220) });
  }
}
