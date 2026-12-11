import type { AppData } from "./smartday";
import {
  getWebPushPublicKey,
  syncWebPushSchedule,
  unsubscribeWebPushDevice,
  type WebPushScheduleItem,
  type WebPushSubscription,
} from "./cloudApi";
import { registerServiceWorker } from "./notify";
import { dateKey, displayTime } from "./smartdayUtils";

const DEVICE_TOKEN_KEY = "smartday-web-push-device";
const MAX_SCHEDULE_AGE_MS = 60_000;
const MAX_SCHEDULE_AHEAD_MS = 90 * 24 * 60 * 60 * 1000;

function getDeviceToken(): string {
  const saved = localStorage.getItem(DEVICE_TOKEN_KEY);
  if (saved && /^[a-f0-9]{64}$/i.test(saved)) return saved;

  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  localStorage.setItem(DEVICE_TOKEN_KEY, token);
  return token;
}

function decodeVapidKey(value: string): ArrayBuffer {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const decoded = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
  const bytes = new Uint8Array(decoded.length);
  for (let index = 0; index < decoded.length; index++) bytes[index] = decoded.charCodeAt(index);
  return bytes.buffer;
}

function serializeSubscription(subscription: PushSubscription): WebPushSubscription {
  const value = subscription.toJSON();
  const p256dh = value.keys?.p256dh;
  const auth = value.keys?.auth;
  if (!value.endpoint || !p256dh || !auth) {
    throw new Error("The browser returned an incomplete push subscription.");
  }
  return { endpoint: value.endpoint, keys: { p256dh, auth } };
}

function localDateTime(date: string, time: string, allowDaylightSavingAdjustment = false): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const [year, month, day] = date.split("-").map(Number);
  const [hours, minutes] = time.split(":").map(Number);
  if (hours > 23 || minutes > 59) return null;

  const result = new Date(year, month - 1, day, hours, minutes);
  if (
    result.getFullYear() !== year ||
    result.getMonth() !== month - 1 ||
    result.getDate() !== day ||
    (!allowDaylightSavingAdjustment &&
      (result.getHours() !== hours || result.getMinutes() !== minutes))
  ) return null;
  return result.getTime();
}

function encodedId(id: string): string {
  if (/^[A-Za-z0-9_-]+$/.test(id)) return id;
  return Array.from(new TextEncoder().encode(id), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function pushItem(
  id: string,
  title: string,
  body: string,
  at: number,
  now: number,
  extra: Pick<WebPushScheduleItem, "repeatDaily" | "clock" | "timeZone"> = {},
): WebPushScheduleItem | null {
  if (at < now - MAX_SCHEDULE_AGE_MS || at > now + MAX_SCHEDULE_AHEAD_MS) return null;
  return {
    id,
    title: title.slice(0, 120),
    body: body.slice(0, 240),
    at,
    ...extra,
  };
}

function nextDailyTime(time: string, now: Date): number | null {
  let at = localDateTime(dateKey(now), time, true);
  if (at === null) return null;
  const isCurrentMinute = at <= now.getTime() &&
    now.getHours() === Number(time.slice(0, 2)) &&
    now.getMinutes() === Number(time.slice(3, 5));
  if (isCurrentMinute) return now.getTime() + 1000;
  if (at <= now.getTime()) {
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    at = localDateTime(dateKey(tomorrow), time, true);
  }
  return at;
}

export function buildWebPushSchedule(data: AppData, now = new Date()): WebPushScheduleItem[] {
  const nowMs = now.getTime();
  const schedule: WebPushScheduleItem[] = [];

  if (data.settings.taskAlarmsEnabled) {
    for (const task of data.tasks) {
      if (task.isCompleted || !task.reminderEnabled) continue;
      const startAt = localDateTime(task.scheduledDate, task.startTime);
      if (startAt === null) continue;
      const id = encodedId(task.id);
      const date = task.scheduledDate;
      const preAlarm = pushItem(
        `task:${id}:pre:${date}`,
        task.title,
        "Your task starts in 15 minutes.",
        startAt - 15 * 60_000,
        nowMs,
      );
      const startAlarm = pushItem(
        `task:${id}:start:${date}`,
        task.title,
        "It is time to start your task.",
        startAt,
        nowMs,
      );
      if (preAlarm) schedule.push(preAlarm);
      if (startAlarm) schedule.push(startAlarm);
    }
  }

  if (data.settings.reminderAlarmsEnabled) {
    for (const reminder of data.reminders) {
      if (reminder.isCompleted) continue;
      const at = localDateTime(reminder.scheduledDate, reminder.time);
      if (at === null) continue;
      const item = pushItem(
        `reminder:${encodedId(reminder.id)}:${reminder.scheduledDate}`,
        reminder.title,
        "Your reminder is due.",
        at,
        nowMs,
      );
      if (item) schedule.push(item);
    }
  }

  if (data.settings.dailyAlarmsEnabled) {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    for (const alarm of data.alarms) {
      if (!alarm.enabled) continue;
      const at = nextDailyTime(alarm.time, now);
      if (at === null) continue;
      const item = pushItem(
        `alarm:${encodedId(alarm.id)}`,
        alarm.label || "Smart Day alarm",
        `It's ${displayTime(alarm.time, data.settings.timeFormat)}.`,
        at,
        nowMs,
        { repeatDaily: true, clock: alarm.time, timeZone },
      );
      if (item) schedule.push(item);
    }
  }

  return schedule;
}

export async function enableWebPush(data: AppData): Promise<number> {
  if (!import.meta.env.PROD) {
    throw new Error("Background delivery is available on the deployed app. Browser alerts can still work while this page is open.");
  }
  if (!("PushManager" in window) || !("serviceWorker" in navigator)) {
    throw new Error("This browser does not support background push. Browser alerts will still work while Smart Day is open.");
  }

  const registration = await registerServiceWorker();
  if (!registration) throw new Error("Smart Day could not register its background notification service.");
  const { publicKey } = await getWebPushPublicKey();
  const subscription = await registration.pushManager.getSubscription() ??
    await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: decodeVapidKey(publicKey),
    });

  const response = await syncWebPushSchedule(
    getDeviceToken(),
    serializeSubscription(subscription),
    buildWebPushSchedule(data),
  );
  return response.scheduled;
}

export async function refreshExistingWebPush(data: AppData): Promise<boolean> {
  if (
    !import.meta.env.PROD ||
    !("PushManager" in window) ||
    !("serviceWorker" in navigator) ||
    !("Notification" in window) ||
    Notification.permission !== "granted"
  ) return false;

  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return false;

  await syncWebPushSchedule(
    getDeviceToken(),
    serializeSubscription(subscription),
    buildWebPushSchedule(data),
  );
  return true;
}

export async function disableWebPush(): Promise<void> {
  if (!("serviceWorker" in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;

  const deviceToken = localStorage.getItem(DEVICE_TOKEN_KEY);
  try {
    if (deviceToken && /^[a-f0-9]{64}$/i.test(deviceToken)) {
      await unsubscribeWebPushDevice(deviceToken);
    }
  } finally {
    await subscription.unsubscribe();
  }
}
