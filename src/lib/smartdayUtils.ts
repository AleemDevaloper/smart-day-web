import type { AppSettings } from "./smartday";

export const defaultSettings: AppSettings = {
  theme: "dark",
  themeStyle: "glass",
  accentColor: "#0AF272",
  notificationsEnabled: false,
  dayStart: "05:00",
  dayEnd: "23:59",
  focusDurationMinutes: 25,
  focusBreakMinutes: 5,
  compactMode: false,
  largeText: false,
  userProfile: null,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validTime(value: unknown): value is string {
  return typeof value === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function boundedInteger(value: unknown, minimum: number, maximum: number, fallback: number) {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(maximum, Math.max(minimum, Math.trunc(value)));
}

export function normalizeSettings(value: unknown): AppSettings {
  const settings = isRecord(value) ? value : {};
  const profile = isRecord(settings.userProfile) ? settings.userProfile : null;
  const accentColor = settings.accentColor;
  return {
    ...defaultSettings,
    theme: settings.theme === "light" || settings.theme === "system" ? settings.theme : "dark",
    themeStyle: settings.themeStyle === "mixed" || settings.themeStyle === "simple" ? settings.themeStyle : "glass",
    accentColor: typeof accentColor === "string" && /^#[\da-f]{6}$/i.test(accentColor) ? accentColor : defaultSettings.accentColor,
    notificationsEnabled: typeof settings.notificationsEnabled === "boolean" ? settings.notificationsEnabled : false,
    dayStart: validTime(settings.dayStart) ? settings.dayStart : defaultSettings.dayStart,
    dayEnd: validTime(settings.dayEnd) ? settings.dayEnd : defaultSettings.dayEnd,
    focusDurationMinutes: boundedInteger(settings.focusDurationMinutes, 5, 120, defaultSettings.focusDurationMinutes),
    focusBreakMinutes: boundedInteger(settings.focusBreakMinutes, 1, 60, defaultSettings.focusBreakMinutes),
    compactMode: typeof settings.compactMode === "boolean" ? settings.compactMode : false,
    largeText: typeof settings.largeText === "boolean" ? settings.largeText : false,
    userProfile: profile && typeof profile.name === "string"
      ? {
          name: profile.name,
          email: typeof profile.email === "string" ? profile.email : "",
          bio: typeof profile.bio === "string" ? profile.bio : "",
        }
      : null,
  };
}

export function makeId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function dateKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function displayTime(time: string) {
  if (!time) return "";
  const [hourText, minute] = time.split(":");
  const hour = Number(hourText);
  if (!Number.isInteger(hour) || !minute) return time;
  return `${hour % 12 || 12}:${minute} ${hour >= 12 ? "PM" : "AM"}`;
}

export function greetingForHour(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  if (hour < 21) return "Good evening";
  return "Good night";
}

export function habitStreak(logs: Record<string, number>, target: number) {
  let count = 0;
  const cursor = new Date();
  if ((logs[dateKey(cursor)] ?? 0) < target) cursor.setDate(cursor.getDate() - 1);
  while ((logs[dateKey(cursor)] ?? 0) >= target && count < 365) {
    count += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return count;
}
