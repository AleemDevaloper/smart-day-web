import webPush from "npm:web-push@3.6.7";
import { jsonResponse, preflightResponse } from "../_shared/cors.ts";
import { createSupabaseAdmin } from "../_shared/supabaseAdmin.ts";

type ScheduleRow = {
  id: string;
  device_token_hash: string;
  event_key: string;
  title: string;
  body: string;
  scheduled_at: string;
  repeat_daily: boolean;
  time_zone: string | null;
  scheduled_time: string | null;
  attempts: number;
};

type DeviceRow = {
  endpoint: string;
  p256dh: string;
  auth_token: string;
};

function localDateParts(timestamp: number, timeZone: string): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(timestamp));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
  };
}

function addLocalDays(date: { year: number; month: number; day: number }, count: number): string {
  const result = new Date(Date.UTC(date.year, date.month - 1, date.day + count));
  return `${result.getUTCFullYear()}-${String(result.getUTCMonth() + 1).padStart(2, "0")}-${String(result.getUTCDate()).padStart(2, "0")}`;
}

function localTimeToTimestamp(date: string, clock: string, timeZone: string): number {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = clock.split(":").map(Number);
  const desired = Date.UTC(year, month - 1, day, hour, minute);
  let candidate = desired;
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

  for (let attempt = 0; attempt < 5; attempt++) {
    const parts = Object.fromEntries(
      formatter.formatToParts(new Date(candidate)).map((part) => [part.type, part.value]),
    );
    const localAsUtc = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour),
      Number(parts.minute),
    );
    const correction = desired - localAsUtc;
    if (correction === 0) return candidate;
    candidate += correction;
  }
  return candidate;
}

function nextDailyTimestamp(schedule: ScheduleRow, now: Date): string {
  const timeZone = schedule.time_zone || "UTC";
  const clock = schedule.scheduled_time || "09:00";
  const date = localDateParts(new Date(schedule.scheduled_at).getTime(), timeZone);
  for (let days = 1; days <= 370; days++) {
    const nextDate = addLocalDays(date, days);
    const next = localTimeToTimestamp(nextDate, clock, timeZone);
    if (next > now.getTime()) return new Date(next).toISOString();
  }
  throw new Error("Could not calculate the next local daily alarm time.");
}

async function updateDailySchedule(
  admin: ReturnType<typeof createSupabaseAdmin>,
  schedule: ScheduleRow,
  now: Date,
): Promise<void> {
  const { error } = await admin.from("web_push_schedules").update({
    scheduled_at: nextDailyTimestamp(schedule, now),
    attempts: 0,
    sent_at: null,
    failed_at: null,
    last_error: null,
    locked_until: null,
    updated_at: now.toISOString(),
  }).eq("id", schedule.id);
  if (error) throw error;
}

async function recordFailure(
  admin: ReturnType<typeof createSupabaseAdmin>,
  schedule: ScheduleRow,
  reason: string,
  now: Date,
): Promise<void> {
  const attempts = schedule.attempts + 1;
  if (attempts >= 10) {
    if (schedule.repeat_daily) {
      await updateDailySchedule(admin, schedule, now);
      return;
    }
    const { error } = await admin.from("web_push_schedules").update({
      attempts,
      failed_at: now.toISOString(),
      last_error: reason.slice(0, 2000),
      locked_until: null,
      updated_at: now.toISOString(),
    }).eq("id", schedule.id);
    if (error) throw error;
    return;
  }

  const { error } = await admin.from("web_push_schedules").update({
    attempts,
    last_error: reason.slice(0, 2000),
    locked_until: null,
    updated_at: now.toISOString(),
  }).eq("id", schedule.id);
  if (error) throw error;
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return preflightResponse();
  if (request.method !== "POST") return jsonResponse({ message: "Method not allowed." }, 405);

  const cronSecret = Deno.env.get("CRON_SECRET");
  if (!cronSecret || request.headers.get("x-cron-secret") !== cronSecret) {
    return jsonResponse({ message: "Unauthorized." }, 401);
  }

  const publicKey = Deno.env.get("WEB_PUSH_VAPID_PUBLIC_KEY");
  const privateKey = Deno.env.get("WEB_PUSH_VAPID_PRIVATE_KEY");
  const subject = Deno.env.get("WEB_PUSH_VAPID_SUBJECT");
  if (!publicKey || !privateKey || !subject) {
    console.error("Web Push VAPID configuration is incomplete.");
    return jsonResponse({ message: "Web Push is not configured." }, 503);
  }

  try {
    webPush.setVapidDetails(subject, publicKey, privateKey);
    const admin = createSupabaseAdmin();
    const now = new Date();
    const nowIso = now.toISOString();
    const { data: due, error: queryError } = await admin
      .from("web_push_schedules")
      .select("id")
      .is("sent_at", null)
      .is("failed_at", null)
      .lte("scheduled_at", nowIso)
      .or(`locked_until.is.null,locked_until.lt.${nowIso}`)
      .order("scheduled_at", { ascending: true })
      .limit(100);
    if (queryError) throw queryError;

    let sent = 0;
    for (const candidate of due ?? []) {
      const { data: claimed, error: claimError } = await admin
        .from("web_push_schedules")
        .update({ locked_until: new Date(now.getTime() + 3 * 60_000).toISOString() })
        .eq("id", candidate.id)
        .or(`locked_until.is.null,locked_until.lt.${nowIso}`)
        .select("id")
        .maybeSingle();
      if (claimError) throw claimError;
      if (!claimed) continue;

      const { data: schedule, error: scheduleError } = await admin
        .from("web_push_schedules")
        .select("*")
        .eq("id", candidate.id)
        .single();
      if (scheduleError) throw scheduleError;

      const { data: device, error: deviceError } = await admin
        .from("web_push_devices")
        .select("endpoint, p256dh, auth_token")
        .eq("device_token_hash", schedule.device_token_hash)
        .maybeSingle();
      if (deviceError) throw deviceError;
      if (!device) {
        const { error } = await admin.from("web_push_schedules").delete().eq("id", schedule.id);
        if (error) throw error;
        continue;
      }

      const typedSchedule = schedule as ScheduleRow;
      const typedDevice = device as DeviceRow;
      const scheduledAt = new Date(typedSchedule.scheduled_at);
      if (now.getTime() - scheduledAt.getTime() > 10 * 60_000) {
        if (typedSchedule.repeat_daily) {
          await updateDailySchedule(admin, typedSchedule, now);
        } else {
          const { error } = await admin.from("web_push_schedules").delete().eq("id", typedSchedule.id);
          if (error) throw error;
        }
        continue;
      }

      let deliveryError: unknown;
      let deliveryFailed = false;
      try {
        await webPush.sendNotification(
          {
            endpoint: typedDevice.endpoint,
            keys: { p256dh: typedDevice.p256dh, auth: typedDevice.auth_token },
          },
          JSON.stringify({
            title: typedSchedule.title,
            body: typedSchedule.body,
            tag: typedSchedule.event_key,
            url: "/",
          }),
          { TTL: 300, urgency: "high" },
        );
      } catch (error) {
        deliveryError = error;
        deliveryFailed = true;
      }

      if (deliveryFailed) {
        const reason = deliveryError instanceof Error ? deliveryError.message : "The push service returned an unknown error.";
        const statusCode = isRecord(deliveryError) && typeof deliveryError.statusCode === "number" ? deliveryError.statusCode : null;
        if (statusCode === 404 || statusCode === 410) {
          const { error: deleteError } = await admin
            .from("web_push_devices")
            .delete()
            .eq("device_token_hash", typedSchedule.device_token_hash);
          if (deleteError) throw deleteError;
          continue;
        }
        console.error("Smart Day web push delivery failed.", { scheduleId: typedSchedule.id, reason });
        await recordFailure(admin, typedSchedule, reason, now);
        continue;
      }

      if (typedSchedule.repeat_daily) {
        await updateDailySchedule(admin, typedSchedule, now);
      } else {
        const { error } = await admin.from("web_push_schedules").delete().eq("id", typedSchedule.id);
        if (error) throw error;
      }
      sent++;
    }

    return jsonResponse({ ok: true, checked: due?.length ?? 0, sent });
  } catch (error) {
    console.error("Could not dispatch Smart Day web push notifications.", error);
    return jsonResponse({ message: "Background notifications could not be dispatched." }, 500);
  }
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
