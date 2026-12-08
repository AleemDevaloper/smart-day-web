import {
  getSettings,
  getTasks,
  getTestAlarm,
  setSettings,
  setTasks,
  setTestAlarm,
} from "./storage";
import { formatClock, parseClock, upcoming } from "./time";
import type { ScheduledAlarm, Task, TaskBucket } from "../types/task";

const BUCKETS: TaskBucket[] = ["tasks", "sectasks", "othtasks"];

export function taskAlarmId(key: TaskBucket, id: number) {
  return `task:${key}:${id}`;
}

function taskToAlarm(task: Task, key: TaskBucket): ScheduledAlarm | null {
  if (!task.hasTimeline || !task.from || !task.alarmAt) return null;
  return {
    id: taskAlarmId(key, task.id),
    title: task.name,
    body: task.to ? `${task.from} – ${task.to}. ${task.description}` : task.description,
    at: task.alarmAt,
    mode: "alarm",
    taskId: task.id,
    storageKey: key,
    repeatDaily: true,
    clock: task.from,
  };
}

export function collectAlarms(now = Date.now()): ScheduledAlarm[] {
  const list: ScheduledAlarm[] = [];
  for (const key of BUCKETS) {
    for (const task of getTasks(key)) {
      const alarm = taskToAlarm(task, key);
      if (alarm) list.push(alarm);
    }
  }

  const settings = getSettings();
  if (settings.dailyReminder && settings.digestAt) {
    const parsed = parseClock(settings.dailyReminderTime);
    list.push({
      id: "digest",
      title: "Smart Day",
      body: digestBody(),
      at: settings.digestAt,
      mode: "notify",
      repeatDaily: true,
      clock: parsed ? formatClock(parsed.h, parsed.m) : "08:00 AM",
    });
  }

  const testAt = getTestAlarm();
  if (testAt) {
    list.push({
      id: "test",
      title: "Test alarm",
      body: "Smart Day alarms are working.",
      at: testAt,
      mode: "alarm",
      repeatDaily: false,
    });
  }

  return list.sort((a, b) => a.at - b.at).filter((alarm) => alarm.at > now - 1000 * 60 * 60 * 18);
}

export function nextAlarm(now = Date.now()) {
  return collectAlarms(now).find((alarm) => alarm.at > now) ?? null;
}

export function dueAlarm(now = Date.now()) {
  return collectAlarms(now).find((alarm) => alarm.at <= now) ?? null;
}

/** Skip alarms that are more than 18 hours late and move them to the next clock time. */
export function sweepStale(now = Date.now()) {
  const cutoff = now - 18 * 60 * 60 * 1000;
  for (const key of BUCKETS) {
    const tasks = getTasks(key);
    let changed = false;
    const next = tasks.map((task) => {
      if (task.alarmAt && task.alarmAt < cutoff && task.from) {
        changed = true;
        return { ...task, alarmAt: upcoming(task.from, now) ?? undefined };
      }
      return task;
    });
    if (changed) setTasks(key, next);
  }
  const settings = getSettings();
  if (settings.dailyReminder && settings.digestAt && settings.digestAt < cutoff) {
    const parsed = parseClock(settings.dailyReminderTime);
    const clock = parsed ? formatClock(parsed.h, parsed.m) : "08:00 AM";
    setSettings({ ...settings, digestAt: upcoming(clock, now) ?? undefined });
  }
  const test = getTestAlarm();
  if (test != null && test < cutoff) setTestAlarm(null);
}

export function digestBody() {
  const today = new Date();
  const key = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const permanent = getTasks("tasks").filter((task) => task.isPermanent && task.date === key);
  const secondary = getTasks("sectasks");
  const parts = [`${permanent.length} permanent today`, `${secondary.length} secondary`];
  if (permanent[0]) parts.push(`First up: ${permanent[0].name}`);
  return parts.join(" · ");
}

export function reschedule(alarm: ScheduledAlarm, mode: "dismiss" | "snooze") {
  if (alarm.id === "test") {
    setTestAlarm(null);
    return;
  }

  if (alarm.id === "digest") {
    const settings = getSettings();
    const next = upcoming(alarm.clock || "08:00 AM", Date.now());
    setSettings({ ...settings, digestAt: mode === "snooze" ? Date.now() + 5 * 60 * 1000 : next ?? undefined });
    return;
  }

  if (!alarm.storageKey || alarm.taskId == null) return;
  const tasks = getTasks(alarm.storageKey);
  const nextAt =
    mode === "snooze"
      ? Date.now() + 5 * 60 * 1000
      : alarm.clock
        ? upcoming(alarm.clock, Date.now())
        : null;
  setTasks(
    alarm.storageKey,
    tasks.map((task) => (task.id === alarm.taskId ? { ...task, alarmAt: nextAt ?? undefined } : task)),
  );
}

export function attachAlarm(task: Task): Task {
  if (task.hasTimeline && task.from) {
    return { ...task, alarmAt: upcoming(task.from) ?? undefined };
  }
  return { ...task, alarmAt: undefined, from: task.from, to: task.to };
}

export function enableDailyReminder(time = "08:00") {
  const parsed = parseClock(time);
  const clock = parsed ? formatClock(parsed.h, parsed.m) : "08:00 AM";
  const settings = getSettings();
  setSettings({
    ...settings,
    dailyReminder: true,
    dailyReminderTime: time,
    digestAt: upcoming(clock) ?? undefined,
  });
}

export function disableDailyReminder() {
  const settings = getSettings();
  setSettings({ ...settings, dailyReminder: false, digestAt: undefined });
}
