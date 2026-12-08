import type { Notice, Settings, Task, TaskBucket } from "../types/task";

const SETTINGS_KEY = "smartday-settings";
const NOTICES_KEY = "smartday-notices";
const TEST_KEY = "smartday-test-alarm";
export const TASKS_EVENT = "smartday-tasks";

export const defaultSettings = (): Settings => ({
  dailyReminder: false,
  dailyReminderTime: "08:00",
});

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function getTasks(key: TaskBucket): Task[] {
  return readJson<Task[]>(key, []);
}

export function setTasks(key: TaskBucket, tasks: Task[]) {
  localStorage.setItem(key, JSON.stringify(tasks));
  window.dispatchEvent(new Event(TASKS_EVENT));
}

export function getSettings(): Settings {
  return { ...defaultSettings(), ...readJson<Partial<Settings>>(SETTINGS_KEY, {}) };
}

export function setSettings(settings: Settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  window.dispatchEvent(new Event(TASKS_EVENT));
}

export function getNotices(): Notice[] {
  return readJson<Notice[]>(NOTICES_KEY, []);
}

export function pushNotice(notice: Notice) {
  const next = [notice, ...getNotices()].slice(0, 20);
  localStorage.setItem(NOTICES_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(TASKS_EVENT));
}

export function getTestAlarm(): number | null {
  const value = localStorage.getItem(TEST_KEY);
  if (!value) return null;
  const at = Number(value);
  return Number.isFinite(at) ? at : null;
}

export function setTestAlarm(at: number | null) {
  if (at == null) localStorage.removeItem(TEST_KEY);
  else localStorage.setItem(TEST_KEY, String(at));
  window.dispatchEvent(new Event(TASKS_EVENT));
}

export function seenIntro(): boolean {
  return localStorage.getItem("hasSeenGetStarted") === "true";
}

export function markIntroSeen() {
  localStorage.setItem("hasSeenGetStarted", "true");
}
