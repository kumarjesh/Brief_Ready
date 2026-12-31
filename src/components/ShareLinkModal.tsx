import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, Link2, X } from "lucide-react";

interface ShareLinkModalProps {
  title: string;
  description: string;
  url: string;
  badgeText?: string;
  onCopy: (text: string, label: string) => void;
  onClose: () => void;
}

export function ShareLinkModal({
  title,
  description,
  url,
  badgeText,
  onCopy,
  onClose,
}: ShareLinkModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleCopyClick = () => {
    onCopy(url, "Link copied to clipboard!");
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg control-radius shadow-2xl p-5 sm:p-6 flex flex-col gap-4"
        style={{
          backgroundColor: "var(--bg-surface)",
          color: "var(--fg-primary)",
          border: "1px solid var(--border-strong)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Link2
                className="h-4 w-4 shrink-0"
                style={{ color: "var(--accent-text)" }}
                aria-hidden="true"
              />
              <h2
                id="share-modal-title"
                className="font-display text-base font-bold"
              >
                {title}
              </h2>
              {badgeText && (
                <span
                  className="rounded px-2 py-0.5 text-[11px] font-semibold"
                  style={{
                    backgroundColor: "var(--confirmed-bg)",
                    color: "var(--confirmed-fg)",
                    border: "1px solid var(--confirmed-border)",
                  }}
                >
                  {badgeText}
                </span>
              )}
            </div>
            <p
              className="text-xs mt-1 leading-relaxed"
              style={{ color: "var(--fg-muted)" }}
            >
              {description}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded hover:bg-black/5 shrink-0"
            style={{ color: "var(--fg-muted)" }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            readOnly
            value={url}
            onFocus={(e) => e.currentTarget.select()}
            aria-label="Shareable URL"
            className="flex-1 min-w-0 h-10 px-3 text-xs font-mono-data control-radius"
            style={{
              backgroundColor: "var(--bg-surface-alt)",
              color: "var(--fg-primary)",
              border: "1px solid var(--border-strong)",
            }}
          />
          <button
            type="button"
            onClick={handleCopyClick}
            className="inline-flex h-10 items-center justify-center gap-1.5 px-4 text-xs font-semibold control-radius whitespace-nowrap shrink-0 transition-opacity hover:opacity-90"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy Link
              </>
            )}
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold transition-opacity hover:opacity-80"
            style={{ color: "var(--accent-text)" }}
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            Open client preview in new tab
          </a>
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 text-xs font-medium control-radius"
            style={{
              backgroundColor: "var(--bg-surface-alt)",
              color: "var(--fg-secondary)",
              border: "1px solid var(--border-subtle)",
            }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
