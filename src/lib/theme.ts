import {
  DEFAULT_SETTINGS,
  SettingsSchema,
  type LedgerSettings,
} from "./validation";

export const SETTINGS_STORAGE_KEY = "kalyana-kuri-settings-v1";

export function resolveEffectiveTheme(
  theme: LedgerSettings["theme"]
): Exclude<LedgerSettings["theme"], "system"> {
  if (theme !== "system") return theme;
  if (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  ) {
    return "midnight-oled";
  }
  return "emerald-kerala";
}

export function applyThemeToDocument(theme: LedgerSettings["theme"]): void {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute(
    "data-theme",
    resolveEffectiveTheme(theme)
  );
}

export function loadLocalSettings(): LedgerSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = SettingsSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveLocalSettings(next: LedgerSettings): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}
