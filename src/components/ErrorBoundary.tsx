import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: "",
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "An unexpected error occurred.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("BriefReady ErrorBoundary caught:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="min-h-screen flex items-center justify-center p-6"
          style={{
            backgroundColor: "var(--bg-canvas)",
            color: "var(--fg-primary)",
          }}
        >
          <div className="surface-card max-w-md w-full p-6 text-center flex flex-col items-center gap-3">
            <AlertTriangle
              className="h-8 w-8"
              style={{ color: "var(--missing-fg)" }}
              aria-hidden="true"
            />
            <h1 className="font-display text-lg font-bold">
              Something went wrong
            </h1>
            <p
              className="text-xs leading-relaxed break-words"
              style={{ color: "var(--fg-muted)" }}
            >
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-2 inline-flex h-9 items-center gap-1.5 px-4 text-xs font-semibold control-radius"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
