import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { collectAlarms, dueAlarm, nextAlarm, reschedule, sweepStale } from "../lib/alarms";
import {
  isIos,
  isStandalone,
  notificationPermission,
  registerServiceWorker,
  requestNotificationPermission,
  scheduleBackgroundNotification,
  showSystemNotification,
} from "../lib/notify";
import { AlarmSound } from "../lib/sound";
import { getNotices, pushNotice, setTestAlarm, TASKS_EVENT } from "../lib/storage";
import type { Notice, ScheduledAlarm } from "../types/task";

type AlarmContextValue = {
  ringing: ScheduledAlarm | null;
  upcoming: ScheduledAlarm | null;
  permission: NotificationPermission | "unsupported";
  notices: Notice[];
  soundReady: boolean;
  iosNeedsInstall: boolean;
  refresh: () => void;
  enableAlerts: () => Promise<NotificationPermission | "unsupported">;
  dismiss: (mode: "dismiss" | "snooze") => void;
  testAlarm: () => void;
  primeSound: () => void;
};

const AlarmContext = createContext<AlarmContextValue | null>(null);

export function AlarmProvider({ children }: { children: ReactNode }) {
  const sound = useRef(new AlarmSound());
  const ringingRef = useRef<ScheduledAlarm | null>(null);
  const scheduledKey = useRef("");
  const announced = useRef("");
  const [ringing, setRinging] = useState<ScheduledAlarm | null>(null);
  const [upcoming, setUpcoming] = useState<ScheduledAlarm | null>(null);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("default");
  const [notices, setNotices] = useState<Notice[]>([]);
  const [soundReady, setSoundReady] = useState(false);
  const [iosNeedsInstall, setIosNeedsInstall] = useState(false);
  const [tick, setTick] = useState(0);

  const refresh = useCallback(() => setTick((value) => value + 1), []);

  useEffect(() => {
    void registerServiceWorker();
    void notificationPermission().then(setPermission);
    setIosNeedsInstall(isIos() && !isStandalone());
    const onChange = () => refresh();
    window.addEventListener(TASKS_EVENT, onChange);
    window.addEventListener("storage", onChange);
    window.addEventListener("focus", onChange);
    document.addEventListener("visibilitychange", onChange);
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === "ALARM_OPEN") refresh();
    };
    navigator.serviceWorker?.addEventListener("message", onMessage);
    return () => {
      window.removeEventListener(TASKS_EVENT, onChange);
      window.removeEventListener("storage", onChange);
      window.removeEventListener("focus", onChange);
      document.removeEventListener("visibilitychange", onChange);
      navigator.serviceWorker?.removeEventListener("message", onMessage);
    };
  }, [refresh]);

  useEffect(() => {
    sweepStale();
    setNotices(getNotices());
    setUpcoming(nextAlarm());

    const due = dueAlarm();
    if (!due || ringingRef.current) return;
    const stamp = `${due.id}:${due.at}`;
    if (announced.current === stamp) return;
    announced.current = stamp;

    pushNotice({ id: stamp, title: due.title, body: due.body, at: Date.now() });
    void showSystemNotification(due);
    setNotices(getNotices());

    if (due.mode === "notify") {
      reschedule(due, "dismiss");
      setUpcoming(nextAlarm());
      return;
    }

    ringingRef.current = due;
    setRinging(due);
    sound.current.start();
    document.title = `Alarm · ${due.title}`;
  }, [tick]);

  useEffect(() => {
    const timer = window.setInterval(() => refresh(), 1000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    if (permission !== "granted") return;
    const future = collectAlarms().filter((alarm) => alarm.at > Date.now());
    const key = future.map((alarm) => `${alarm.id}@${alarm.at}`).join("|");
    if (key === scheduledKey.current) return;
    scheduledKey.current = key;
    future.forEach((alarm) => {
      void scheduleBackgroundNotification(alarm);
    });
  }, [permission, tick]);

  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const request = async () => {
      if (!("wakeLock" in navigator) || document.visibilityState !== "visible") return;
      if (!ringing && !(upcoming && upcoming.at - Date.now() < 30 * 60 * 1000)) return;
      try {
        lock = await navigator.wakeLock.request("screen");
      } catch {
        lock = null;
      }
    };
    const onVisible = () => {
      if (!cancelled) void request();
    };
    void request();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release();
    };
  }, [ringing, upcoming]);

  const primeSound = useCallback(() => {
    sound.current.unlock();
    setSoundReady(sound.current.unlocked);
  }, []);

  const enableAlerts = useCallback(async () => {
    primeSound();
    const result = await requestNotificationPermission();
    setPermission(result);
    return result;
  }, [primeSound]);

  const dismiss = useCallback((mode: "dismiss" | "snooze") => {
    const current = ringingRef.current;
    if (!current) return;
    sound.current.stop();
    reschedule(current, mode);
    ringingRef.current = null;
    setRinging(null);
    document.title = "Smart Day";
    refresh();
  }, [refresh]);

  const testAlarm = useCallback(() => {
    primeSound();
    setTestAlarm(Date.now() + 5000);
  }, [primeSound]);

  const value = useMemo(
    () => ({
      ringing,
      upcoming,
      permission,
      notices,
      soundReady,
      iosNeedsInstall,
      refresh,
      enableAlerts,
      dismiss,
      testAlarm,
      primeSound,
    }),
    [ringing, upcoming, permission, notices, soundReady, iosNeedsInstall, refresh, enableAlerts, dismiss, testAlarm, primeSound],
  );

  return <AlarmContext.Provider value={value}>{children}</AlarmContext.Provider>;
}

export function useAlarms() {
  const ctx = useContext(AlarmContext);
  if (!ctx) throw new Error("useAlarms must be used inside AlarmProvider");
  return ctx;
}
