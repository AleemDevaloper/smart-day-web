import type { ScheduledAlarm } from "../types/task";

type TriggerCtor = new (timestamp: number) => unknown;

function triggerCtor(): TriggerCtor | null {
  const ctor = (window as unknown as { TimestampTrigger?: TriggerCtor }).TimestampTrigger;
  return ctor ?? null;
}

export function notificationsSupported() {
  return "Notification" in window;
}

export async function notificationPermission(): Promise<NotificationPermission | "unsupported"> {
  if (!notificationsSupported()) return "unsupported";
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationPermission | "unsupported"> {
  if (!notificationsSupported()) return "unsupported";
  if (Notification.permission !== "default") return Notification.permission;
  return Notification.requestPermission();
}

export async function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return null;
  try {
    return await navigator.serviceWorker.register("/sw.js");
  } catch (error) {
    console.warn("Service worker registration failed", error);
    return null;
  }
}

export async function showSystemNotification(
  alarm: Pick<ScheduledAlarm, "id" | "title" | "body">,
  preferences: { vibrationEnabled?: boolean; tag?: string } = {},
) {
  if (!notificationsSupported() || Notification.permission !== "granted") return;

  const tag = preferences.tag ?? alarm.id;
  const payload = {
    body: alarm.body,
    tag,
    icon: "/logo.png",
    badge: "/logo.png",
    renotify: true,
    requireInteraction: true,
    vibrate: preferences.vibrationEnabled === false ? [] : [400, 180, 400, 180, 700],
    data: { tag },
  };

  try {
    const reg = await navigator.serviceWorker?.ready;
    if (reg) {
      await reg.showNotification(alarm.title, payload);
      return;
    }
  } catch {
    /* fall through to the page Notification constructor */
  }

  try {
    const fallback = new Notification(alarm.title, { body: alarm.body, tag, icon: "/logo.png" });
    fallback.onclick = () => {
      window.focus();
      fallback.close();
    };
  } catch (error) {
    console.warn("The browser could not display a system notification", error);
  }
}

/** Chrome Android can fire this even after the page is closed. Other browsers ignore it. */
export async function scheduleBackgroundNotification(alarm: ScheduledAlarm) {
  const Trigger = triggerCtor();
  if (!Trigger || !("serviceWorker" in navigator) || Notification.permission !== "granted") return false;
  try {
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification(alarm.title, {
      body: alarm.body,
      tag: alarm.id,
      icon: "/logo.png",
      showTrigger: new Trigger(alarm.at),
      data: { tag: alarm.id },
    } as NotificationOptions);
    return true;
  } catch {
    return false;
  }
}

export function isIos() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

export function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}
