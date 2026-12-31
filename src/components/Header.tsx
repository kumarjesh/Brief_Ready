import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Cloud,
  History,
  LogIn,
  LogOut,
  Palette,
  Plus,
  Trash2,
} from "lucide-react";
import type { User } from "firebase/auth";
import type { SavedBrief, ThemeId } from "../types/brief.ts";
import { calculateClarityScore } from "../lib/clarityScore.ts";

interface HeaderProps {
  theme: ThemeId;
  onThemeChange: (theme: ThemeId) => void;
  savedBriefs: SavedBrief[];
  activeBriefId: string | null;
  onSelectBrief: (id: string) => void;
  onDeleteBrief: (id: string) => void;
  onNewRequest: () => void;
  user: User | null;
  authReady: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

const THEME_OPTIONS: {
  id: ThemeId;
  label: string;
  description: string;
  swatches: [string, string, string];
}[] = [
  {
    id: "executive",
    label: "Executive Slate",
    description: "Deep slate header & indigo accents",
    swatches: ["#0f172a", "#ffffff", "#3730a3"],
  },
  {
    id: "editorial",
    label: "Editorial Paper",
    description: "Warm paper & studio charcoal type",
    swatches: ["#fafaf9", "#18181b", "#047857"],
  },
  {
    id: "dark-focus",
    label: "Dark Focus Mode",
    description: "Deep navy canvas & teal accents",
    swatches: ["#0b1120", "#1e293b", "#14b8a6"],
  },
];

function formatShortDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

export function Header({
  theme,
  onThemeChange,
  savedBriefs,
  activeBriefId,
  onSelectBrief,
  onDeleteBrief,
  onNewRequest,
  user,
  authReady,
  onSignIn,
  onSignOut,
}: HeaderProps) {
  const [openMenu, setOpenMenu] = useState<"theme" | "history" | "account" | null>(
    null
  );
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpenMenu(null);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, []);

  const currentTheme =
    THEME_OPTIONS.find((t) => t.id === theme) ?? THEME_OPTIONS[0];

  return (
    <header
      className="sticky top-0 z-40 h-14 border-b transition-colors duration-200"
      style={{
        backgroundColor: "var(--bg-header)",
        borderColor: "var(--border-header)",
        color: "var(--fg-header)",
      }}
    >
      <div
        ref={menuRef}
        className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6"
      >
        {/* Brand Wordmark */}
        <button
          type="button"
          onClick={onNewRequest}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 rounded focus-visible:outline-2"
          aria-label="BriefReady home"
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect
              x="2"
              y="2"
              width="20"
              height="20"
              rx="4"
              fill="var(--accent)"
            />
            <path
              d="M7 8.5h10M7 12h6.5M7 15.5h4.5"
              stroke="var(--accent-fg)"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <circle cx="16.5" cy="15.5" r="1.75" fill="var(--accent-fg)" />
          </svg>
          <span className="font-display text-lg font-bold tracking-tight">
            BriefReady
          </span>
        </button>

        {/* Controls */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Saved Briefs Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() =>
                setOpenMenu(openMenu === "history" ? null : "history")
              }
              aria-expanded={openMenu === "history"}
              aria-haspopup="listbox"
              className="flex h-9 items-center gap-1.5 px-2.5 sm:px-3 text-xs sm:text-sm font-medium control-radius whitespace-nowrap shrink-0 transition-colors duration-150"
              style={{
                backgroundColor: "var(--bg-header-control)",
                color: "var(--fg-header)",
                border: "1px solid var(--border-header)",
              }}
            >
              <History className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Saved Briefs</span>
              <span
                className="font-mono-data text-xs tabular-nums opacity-80"
                aria-label={`${savedBriefs.length} saved`}
              >
                {savedBriefs.length}
              </span>
              <ChevronDown
                className="h-3.5 w-3.5 shrink-0 opacity-75"
                aria-hidden="true"
              />
            </button>

            {openMenu === "history" && (
              <div
                role="listbox"
                aria-label="Saved briefs history"
                className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden control-radius shadow-xl z-50"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  color: "var(--fg-primary)",
                  border: "1px solid var(--border-strong)",
                }}
              >
                <div
                  className="flex items-center justify-between px-3.5 py-2.5 border-b text-xs font-semibold"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--fg-muted)",
                  }}
                >
                  <span>{user ? "Cloud Saved Briefs" : "Local Saved Briefs"}</span>
                  <span className="font-mono-data tabular-nums">
                    {savedBriefs.length}
                  </span>
                </div>

                {savedBriefs.length === 0 ? (
                  <div
                    className="px-4 py-6 text-center text-sm"
                    style={{ color: "var(--fg-muted)" }}
                  >
                    No saved briefs yet. Analyze a client message to save it
                    automatically in this browser.
                  </div>
                ) : (
                  <ul className="max-h-80 overflow-y-auto pane-scroll divide-y divide-[var(--border-subtle)]">
                    {savedBriefs.map((item) => {
                      const metrics = calculateClarityScore(item.analysis);
                      const isActive = item.id === activeBriefId;
                      return (
                        <li
                          key={item.id}
                          className="flex items-start gap-2 px-3.5 py-2.5 transition-colors duration-150"
                          style={{
                            backgroundColor: isActive
                              ? "var(--accent-soft)"
                              : "transparent",
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              onSelectBrief(item.id);
                              setOpenMenu(null);
                            }}
                            className="min-w-0 flex-1 text-left"
                          >
                            <div className="flex items-center gap-1.5">
                              {isActive && (
                                <Check
                                  className="h-3.5 w-3.5 shrink-0"
                                  style={{ color: "var(--accent-text)" }}
                                  aria-hidden="true"
                                />
                              )}
                              <span
                                className="truncate text-sm font-semibold"
                                style={{ color: "var(--fg-primary)" }}
                              >
                                {item.title}
                              </span>
                            </div>
                            <div
                              className="mt-1 flex items-center gap-2 text-xs tabular-nums"
                              style={{ color: "var(--fg-muted)" }}
                            >
                              <span className="font-mono-data font-medium">
                                {metrics.score}% clarity
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{metrics.verdict}</span>
                              <span aria-hidden="true">·</span>
                              <span>{formatShortDate(item.updatedAt)}</span>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteBrief(item.id);
                            }}
                            aria-label={`Delete ${item.title}`}
                            className="mt-0.5 rounded p-1.5 transition-colors duration-150 hover:bg-[var(--missing-bg)] hover:text-[var(--missing-fg)] shrink-0"
                            style={{ color: "var(--fg-muted)" }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* UI Style Theme Switcher */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === "theme" ? null : "theme")}
              aria-expanded={openMenu === "theme"}
              aria-haspopup="listbox"
              aria-label={`UI theme: ${currentTheme.label}`}
              className="flex h-9 items-center gap-1.5 px-2.5 sm:px-3 text-xs sm:text-sm font-medium control-radius whitespace-nowrap shrink-0 transition-colors duration-150"
              style={{
                backgroundColor: "var(--bg-header-control)",
                color: "var(--fg-header)",
                border: "1px solid var(--border-header)",
              }}
            >
              <Palette className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden md:inline">{currentTheme.label}</span>
              <span className="hidden sm:inline md:hidden">Theme</span>
              <ChevronDown
                className="h-3.5 w-3.5 shrink-0 opacity-75"
                aria-hidden="true"
              />
            </button>

            {openMenu === "theme" && (
              <div
                role="listbox"
                aria-label="Choose UI style theme"
                className="absolute right-0 mt-2 w-72 overflow-hidden control-radius shadow-xl z-50"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  color: "var(--fg-primary)",
                  border: "1px solid var(--border-strong)",
                }}
              >
                <div
                  className="px-3.5 py-2 border-b text-xs font-semibold"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--fg-muted)",
                  }}
                >
                  UI Style Preview
                </div>
                <div className="p-1.5 flex flex-col gap-1">
                  {THEME_OPTIONS.map((opt) => {
                    const selected = opt.id === theme;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => {
                          onThemeChange(opt.id);
                          setOpenMenu(null);
                        }}
                        className="flex items-center justify-between gap-3 rounded px-2.5 py-2 text-left transition-colors duration-150"
                        style={{
                          backgroundColor: selected
                            ? "var(--accent-soft)"
                            : "transparent",
                        }}
                      >
                        <div className="min-w-0">
                          <div
                            className="flex items-center gap-1.5 text-sm font-semibold"
                            style={{ color: "var(--fg-primary)" }}
                          >
                            {opt.label}
                            {selected && (
                              <Check
                                className="h-3.5 w-3.5 shrink-0"
                                style={{ color: "var(--accent-text)" }}
                                aria-hidden="true"
                              />
                            )}
                          </div>
                          <div
                            className="text-xs"
                            style={{ color: "var(--fg-muted)" }}
                          >
                            {opt.description}
                          </div>
                        </div>
                        <div
                          className="flex items-center -space-x-1 shrink-0"
                          aria-hidden="true"
                        >
                          {opt.swatches.map((hex, i) => (
                            <span
                              key={i}
                              className="h-4 w-4 rounded-full border border-black/20"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Google Account / Cloud Sync */}
          {authReady && (
            <div className="relative">
              {user ? (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setOpenMenu(openMenu === "account" ? null : "account")
                    }
                    aria-expanded={openMenu === "account"}
                    aria-haspopup="menu"
                    aria-label="Account menu"
                    className="flex h-9 items-center gap-1.5 px-2 sm:px-2.5 text-xs font-medium control-radius whitespace-nowrap shrink-0 transition-colors duration-150"
                    style={{
                      backgroundColor: "var(--bg-header-control)",
                      color: "var(--fg-header)",
                      border: "1px solid var(--border-header)",
                    }}
                  >
                    {user.photoURL ? (
                      <img
                        src={user.photoURL}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="h-5 w-5 rounded-full object-cover shrink-0"
                      />
                    ) : (
                      <span
                        className="h-5 w-5 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0"
                        style={{
                          backgroundColor: "var(--accent)",
                          color: "var(--accent-fg)",
                        }}
                      >
                        {(user.displayName || user.email || "U")
                          .slice(0, 1)
                          .toUpperCase()}
                      </span>
                    )}
                    <span className="hidden xl:inline max-w-[110px] truncate">
                      {user.displayName?.split(" ")[0] || "Account"}
                    </span>
                    <ChevronDown
                      className="h-3.5 w-3.5 shrink-0 opacity-75"
                      aria-hidden="true"
                    />
                  </button>

                  {openMenu === "account" && (
                    <div
                      role="menu"
                      aria-label="User account"
                      className="absolute right-0 mt-2 w-64 overflow-hidden control-radius shadow-xl z-50"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        color: "var(--fg-primary)",
                        border: "1px solid var(--border-strong)",
                      }}
                    >
                      <div
                        className="px-3.5 py-3 border-b"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        <div
                          className="text-sm font-semibold truncate"
                          style={{ color: "var(--fg-primary)" }}
                        >
                          {user.displayName || "BriefReady User"}
                        </div>
                        <div
                          className="text-xs truncate mt-0.5"
                          style={{ color: "var(--fg-muted)" }}
                        >
                          {user.email}
                        </div>
                        <div
                          className="mt-2 inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium"
                          style={{
                            backgroundColor: "var(--confirmed-bg)",
                            color: "var(--confirmed-fg)",
                            border: "1px solid var(--confirmed-border)",
                          }}
                        >
                          <Cloud className="h-3 w-3 shrink-0" aria-hidden="true" />
                          Cloud sync active
                        </div>
                      </div>
                      <div className="p-1.5">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setOpenMenu(null);
                            onSignOut();
                          }}
                          className="w-full flex items-center gap-2 rounded px-2.5 py-2 text-xs font-medium text-left transition-colors hover:bg-[var(--missing-bg)] hover:text-[var(--missing-fg)]"
                          style={{ color: "var(--fg-secondary)" }}
                        >
                          <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          Sign out
                        </button>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="flex h-9 items-center gap-1.5 px-2.5 sm:px-3 text-xs font-semibold control-radius whitespace-nowrap shrink-0 transition-colors duration-150"
                  style={{
                    backgroundColor: "var(--bg-header-control)",
                    color: "var(--fg-header)",
                    border: "1px solid var(--border-header)",
                  }}
                  title="Sign in with Google for cloud sync, shareable Q&A links, and scope receipts"
                >
                  <LogIn className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">Sign in</span>
                </button>
              )}
            </div>
          )}

          {/* Primary Action: New Request */}
          <button
            type="button"
            onClick={onNewRequest}
            className="flex h-9 items-center gap-1.5 px-3 sm:px-4 text-xs sm:text-sm font-semibold control-radius whitespace-nowrap shrink-0 transition-opacity duration-150 hover:opacity-90"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">New Request</span>
            <span className="sm:hidden">New</span>
          </button>
        </div>
      </div>
    </header>
  );
}
