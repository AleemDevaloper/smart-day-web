export function todayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function tomorrowKey(date = new Date()): string {
  const next = new Date(date);
  next.setDate(next.getDate() + 1);
  return todayKey(next);
}

export function parseClock(label: string): { h: number; m: number } | null {
  const match = label.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!match) return null;
  let h = Number(match[1]);
  const m = Number(match[2]);
  if (Number.isNaN(h) || Number.isNaN(m) || m > 59) return null;
  const suffix = match[3]?.toUpperCase();
  if (suffix) {
    if (h < 1 || h > 12) return null;
    if (suffix === "PM" && h < 12) h += 12;
    if (suffix === "AM" && h === 12) h = 0;
  } else if (h > 23) {
    return null;
  }
  return { h, m };
}

export function formatClock(hours: number, minutes: number): string {
  const suffix = hours >= 12 ? "PM" : "AM";
  const hr = hours % 12 || 12;
  return `${String(hr).padStart(2, "0")}:${String(minutes).padStart(2, "0")} ${suffix}`;
}

export function fromTimeInput(value: string): string {
  const parsed = parseClock(value);
  if (!parsed) return "";
  return formatClock(parsed.h, parsed.m);
}

export function toTimeInput(label?: string): string {
  if (!label) return "";
  const parsed = parseClock(label);
  if (!parsed) return "";
  return `${String(parsed.h).padStart(2, "0")}:${String(parsed.m).padStart(2, "0")}`;
}

/** Next timestamp strictly after `after` for a clock label. */
export function upcoming(label: string, after = Date.now()): number | null {
  const parsed = parseClock(label);
  if (!parsed) return null;
  const target = new Date(after);
  target.setHours(parsed.h, parsed.m, 0, 0);
  if (target.getTime() <= after) target.setDate(target.getDate() + 1);
  return target.getTime();
}

export function formatWhen(at: number): string {
  return new Date(at).toLocaleString([], {
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatDateLabel(dateKey: string): string {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}
