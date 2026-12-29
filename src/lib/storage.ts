import type { SavedBrief, ThemeId } from "../types/brief.ts";

const BRIEFS_STORAGE_KEY = "briefready_saved_briefs_v1";
const THEME_STORAGE_KEY = "briefready_theme_v1";

export function loadSavedBriefs(): SavedBrief[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(BRIEFS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function persistSavedBriefs(briefs: SavedBrief[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(BRIEFS_STORAGE_KEY, JSON.stringify(briefs));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function loadSavedTheme(): ThemeId {
  if (typeof window === "undefined") return "executive";
  try {
    const val = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (val === "executive" || val === "editorial" || val === "dark-focus") {
      return val;
    }
  } catch {
    // Ignore storage access errors
  }
  return "executive";
}

export function persistTheme(theme: ThemeId): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage access errors
  }
}

export function deriveBriefTitle(rawText: string, projectGoal?: string): string {
  const source =
    projectGoal && projectGoal !== "To be confirmed" ? projectGoal : rawText;
  const cleaned = source.replace(/\s+/g, " ").trim();
  if (!cleaned) return "Untitled Brief";
  const words = cleaned.split(" ").slice(0, 6).join(" ");
  return words.length < cleaned.length ? `${words}…` : words;
}
