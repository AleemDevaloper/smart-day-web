import { jsonResponse, preflightResponse } from "../_shared/cors.ts";
import { createSupabaseAdmin } from "../_shared/supabaseAdmin.ts";

type ScheduleItem = {
  id: string;
  title: string;
  body?: string;
  at: number;
  repeatDaily?: boolean;
  clock?: string;
  timeZone?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validPushEndpoint(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443")) return false;
    const host = url.hostname.toLowerCase();
    return host === "fcm.googleapis.com" ||
      host === "push.apple.com" ||
      host.endsWith(".push.apple.com") ||
      host.endsWith(".push.services.mozilla.com") ||
      host.endsWith(".notify.windows.com");
  } catch {
    return false;
  }
}

function validTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

async function hashDeviceToken(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function validateSchedule(value: unknown): ScheduleItem[] | null {
  if (!Array.isArray(value) || value.length > 500) return null;
  const ids = new Set<string>();
  const now = Date.now();
  const maximum = now + 90 * 24 * 60 * 60 * 1000;

  for (const item of value) {
    if (!isRecord(item)) return null;
    if (
      typeof item.id !== "string" ||
      !/^[A-Za-z0-9:_-]{1,180}$/.test(item.id) ||
      ids.has(item.id) ||
      typeof item.title !== "string" ||
      item.title.length === 0 ||
      item.title.length > 120 ||
      (item.body !== undefined && typeof item.body !== "string") ||
      (typeof item.body === "string" && item.body.length > 240) ||
      typeof item.at !== "number" ||
      !Number.isSafeInteger(item.at) ||
      item.at < now - 60_000 ||
      item.at > maximum ||
      (item.repeatDaily !== undefined && typeof item.repeatDaily !== "boolean")
    ) return null;

    if (item.repeatDaily) {
      if (
        typeof item.clock !== "string" ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(item.clock) ||
        typeof item.timeZone !== "string" ||
        !validTimeZone(item.timeZone)
      ) return null;
    }
    ids.add(item.id);
  }
  return value as ScheduleItem[];
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return preflightResponse();
  if (request.method !== "POST") return jsonResponse({ message: "Method not allowed." }, 405);

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return jsonResponse({ message: "The push schedule request is not valid JSON." }, 400);
  }
  if (
    !isRecord(payload) ||
    typeof payload.deviceToken !== "string" ||
    !/^[a-f0-9]{64}$/i.test(payload.deviceToken) ||
    !isRecord(payload.subscription) ||
    typeof payload.subscription.endpoint !== "string" ||
    payload.subscription.endpoint.length > 2048 ||
    !validPushEndpoint(payload.subscription.endpoint) ||
    !isRecord(payload.subscription.keys) ||
    typeof payload.subscription.keys.p256dh !== "string" ||
    payload.subscription.keys.p256dh.length > 255 ||
    typeof payload.subscription.keys.auth !== "string" ||
    payload.subscription.keys.auth.length > 255
  ) {
    return jsonResponse({ message: "The browser push subscription is invalid or unsupported." }, 422);
  }

  const schedule = validateSchedule(payload.schedule);
  if (!schedule) return jsonResponse({ message: "The background alarm schedule is invalid." }, 422);

  try {
    const deviceTokenHash = await hashDeviceToken(payload.deviceToken);
    const admin = createSupabaseAdmin();
    const authorization = request.headers.get("authorization");
    const accessToken = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!accessToken) return jsonResponse({ message: "Authentication is required." }, 401);
    const { data: authData, error: authError } = await admin.auth.getUser(accessToken);
    if (authError || !authData.user) return jsonResponse({ message: "The session is invalid or expired." }, 401);
    const { error: deviceError } = await admin.from("web_push_devices").upsert({
      device_token_hash: deviceTokenHash,
      user_id: authData.user.id,
      endpoint: payload.subscription.endpoint,
      p256dh: payload.subscription.keys.p256dh,
      auth_token: payload.subscription.keys.auth,
      last_seen_at: new Date().toISOString(),
    }, { onConflict: "device_token_hash" });
    if (deviceError) throw deviceError;

    if (schedule.length > 0) {
      const { error: scheduleError } = await admin.from("web_push_schedules").upsert(
        schedule.map((item) => ({
          device_token_hash: deviceTokenHash,
          event_key: item.id,
          title: item.title,
          body: item.body ?? "",
          scheduled_at: new Date(item.at).toISOString(),
          repeat_daily: item.repeatDaily ?? false,
          time_zone: item.repeatDaily ? item.timeZone : null,
          scheduled_time: item.repeatDaily ? item.clock : null,
          attempts: 0,
          sent_at: null,
          failed_at: null,
          last_error: null,
          locked_until: null,
        })),
        { onConflict: "device_token_hash,event_key" },
      );
      if (scheduleError) throw scheduleError;
    }

    let staleSchedules = admin.from("web_push_schedules").delete().eq("device_token_hash", deviceTokenHash);
    if (schedule.length > 0) {
      const eventKeys = schedule.map((item) => `"${item.id}"`).join(",");
      staleSchedules = staleSchedules.not("event_key", "in", `(${eventKeys})`);
    }
    const { error: staleError } = await staleSchedules;
    if (staleError) throw staleError;

    return jsonResponse({
      ok: true,
      scheduled: schedule.length,
      lastSyncedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Could not save the Smart Day push schedule.", error);
    return jsonResponse({ message: "The background alarm schedule could not be saved." }, 500);
  }
});
