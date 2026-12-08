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
