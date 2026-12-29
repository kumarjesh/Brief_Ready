import { Check } from "lucide-react";

export function Toast({ message }: { message: string | null }) {
  if (!message) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="toast-enter fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-2.5 text-sm font-semibold control-radius shadow-lg"
      style={{
        backgroundColor: "var(--bg-header)",
        color: "var(--fg-header)",
        border: "1px solid var(--border-header)",
      }}
    >
      <Check
        className="h-4 w-4 shrink-0"
        style={{ color: "var(--confirmed-bar)" }}
        aria-hidden="true"
      />
      <span>{message}</span>
    </div>
  );
}
