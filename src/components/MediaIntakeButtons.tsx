import { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, Mic, Square, Upload } from "lucide-react";
import { extractTextFromMediaFile } from "../lib/mediaHelpers.ts";

interface MediaIntakeButtonsProps {
  onExtracted: (text: string, mediaType: "image" | "audio") => void;
  onError: (message: string) => void;
  disabled?: boolean;
  compact?: boolean;
}

export function MediaIntakeButtons({
  onExtracted,
  onError,
  disabled = false,
  compact = false,
}: MediaIntakeButtonsProps) {
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [busyType, setBusyType] = useState<"image" | "audio" | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);

  const canRecord =
    typeof window !== "undefined" &&
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== "undefined";

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const handleFile = async (file: File | undefined, mediaType: "image" | "audio") => {
    if (!file) return;
    setBusyType(mediaType);
    onError("");
    try {
      const result = await extractTextFromMediaFile(file, mediaType);
      onExtracted(result.text, mediaType);
    } catch (err) {
      onError(
        err instanceof Error
          ? err.message
          : `Could not extract text from ${mediaType}.`
      );
    } finally {
      setBusyType(null);
      if (imageInputRef.current) imageInputRef.current.value = "";
      if (audioInputRef.current) audioInputRef.current.value = "";
    }
  };

  const stopRecording = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const startRecording = async () => {
    if (!canRecord) {
      onError("Voice recording is not supported in this browser — upload an audio file instead.");
      return;
    }
    onError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const preferredMime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm"
        : MediaRecorder.isTypeSupported("audio/mp4")
        ? "audio/mp4"
        : "";
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        const mime = recorder.mimeType || preferredMime || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: mime });
        chunksRef.current = [];
        if (blob.size < 200) {
          onError("Recording was too short to transcribe.");
          return;
        }
        setBusyType("audio");
        try {
          const result = await extractTextFromMediaFile(blob, "audio", mime);
          onExtracted(result.text, "audio");
        } catch (err) {
          onError(
            err instanceof Error
              ? err.message
              : "Could not transcribe voice recording."
          );
        } finally {
          setBusyType(null);
        }
      };

      recorderRef.current = recorder;
      recorder.start();
      setRecordSeconds(0);
      setIsRecording(true);
      timerRef.current = setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      onError("Microphone permission denied. You can upload a voice note file instead.");
    }
  };

  const isBusy = busyType !== null;
  const btnHeight = compact ? "h-8 px-2.5 text-xs" : "h-9 px-3 text-xs";

  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(e) => void handleFile(e.target.files?.[0], "image")}
        aria-hidden="true"
      />
      <input
        ref={audioInputRef}
        type="file"
        accept="audio/*,.ogg,.m4a,.mp3,.wav,.webm,.aac"
        className="hidden"
        onChange={(e) => void handleFile(e.target.files?.[0], "audio")}
        aria-hidden="true"
      />

      <button
        type="button"
        disabled={disabled || isBusy || isRecording}
        onClick={() => imageInputRef.current?.click()}
        className={`inline-flex ${btnHeight} items-center gap-1.5 font-medium control-radius whitespace-nowrap shrink-0 transition-colors duration-150 disabled:opacity-45 disabled:cursor-not-allowed`}
        style={{
          backgroundColor: "var(--bg-surface-alt)",
          color: "var(--fg-primary)",
          border: "1px solid var(--border-subtle)",
        }}
        title="Extract verbatim client text from a WhatsApp or email screenshot"
      >
        {busyType === "image" ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
        ) : (
          <ImagePlus
            className="h-3.5 w-3.5 shrink-0"
            style={{ color: "var(--accent-text)" }}
            aria-hidden="true"
          />
        )}
        <span>{busyType === "image" ? "Reading…" : compact ? "Screenshot" : "WhatsApp Screenshot"}</span>
      </button>

      <button
        type="button"
        disabled={disabled || isBusy || isRecording}
        onClick={() => audioInputRef.current?.click()}
        className={`inline-flex ${btnHeight} items-center gap-1.5 font-medium control-radius whitespace-nowrap shrink-0 transition-colors duration-150 disabled:opacity-45 disabled:cursor-not-allowed`}
        style={{
          backgroundColor: "var(--bg-surface-alt)",
          color: "var(--fg-primary)",
          border: "1px solid var(--border-subtle)",
        }}
        title="Upload and transcribe a WhatsApp voice note (.ogg, .m4a, .mp3, .wav)"
      >
        {busyType === "audio" ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
        ) : (
          <Upload
            className="h-3.5 w-3.5 shrink-0"
            style={{ color: "var(--accent-text)" }}
            aria-hidden="true"
          />
        )}
        <span>{busyType === "audio" ? "Transcribing…" : compact ? "Audio" : "Upload Voice Note"}</span>
      </button>

      {canRecord && (
        <button
          type="button"
          disabled={disabled || isBusy}
          onClick={isRecording ? stopRecording : () => void startRecording()}
          className={`inline-flex ${btnHeight} items-center gap-1.5 font-medium control-radius whitespace-nowrap shrink-0 transition-colors duration-150 disabled:opacity-45`}
          style={{
            backgroundColor: isRecording
              ? "var(--missing-bg)"
              : "var(--bg-surface-alt)",
            color: isRecording ? "var(--missing-fg)" : "var(--fg-primary)",
            border: `1px solid ${
              isRecording ? "var(--missing-border)" : "var(--border-subtle)"
            }`,
          }}
        >
          {isRecording ? (
            <>
              <Square className="h-3 w-3 shrink-0 fill-current" aria-hidden="true" />
              <span className="font-mono-data tabular-nums">
                Stop ({recordSeconds}s)
              </span>
            </>
          ) : (
            <>
              <Mic
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: "var(--accent-text)" }}
                aria-hidden="true"
              />
              <span>{compact ? "Record" : "Record Voice"}</span>
            </>
          )}
        </button>
      )}
    </div>
  );
}
