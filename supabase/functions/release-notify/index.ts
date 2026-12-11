import webPush from "npm:web-push@3.6.7";
import { jsonResponse, preflightResponse } from "../_shared/cors.ts";
import { createSupabaseAdmin } from "../_shared/supabaseAdmin.ts";

type PushDevice = {
  device_token_hash: string;
  endpoint: string;
  p256dh: string;
  auth_token: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return preflightResponse();
  if (request.method !== "POST") return jsonResponse({ message: "Method not allowed." }, 405);

  const releaseSecret = Deno.env.get("APP_RELEASE_NOTIFICATION_SECRET");
  if (!releaseSecret) return jsonResponse({ message: "Release notifications are not configured." }, 503);
  if (request.headers.get("x-release-secret") !== releaseSecret) {
    return jsonResponse({ message: "Unauthorized." }, 401);
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return jsonResponse({ message: "The release notification request is not valid JSON." }, 400);
  }
  if (!isRecord(payload) || typeof payload.version !== "string" || !/^[a-f0-9]{7,64}$/i.test(payload.version)) {
    return jsonResponse({ message: "A valid deployed commit version is required." }, 422);
  }
  const version = payload.version;

  try {
    const admin = createSupabaseAdmin();
    const { data: existing, error: existingError } = await admin
      .from("web_push_release_announcements")
      .select("version")
      .eq("version", version)
      .maybeSingle();
    if (existingError) throw existingError;
    if (existing) return jsonResponse({ ok: true, duplicate: true, version });

    const publicKey = Deno.env.get("WEB_PUSH_VAPID_PUBLIC_KEY");
    const privateKey = Deno.env.get("WEB_PUSH_VAPID_PRIVATE_KEY");
    const subject = Deno.env.get("WEB_PUSH_VAPID_SUBJECT");
    if (!publicKey || !privateKey || !subject) {
      return jsonResponse({ message: "Web Push is not configured." }, 503);
    }
    webPush.setVapidDetails(subject, publicKey, privateKey);

    let deviceCount = 0;
    let deliveredCount = 0;
    let failedCount = 0;
    let cursor = "";
    while (true) {
      let pageQuery = admin
        .from("web_push_devices")
        .select("device_token_hash, endpoint, p256dh, auth_token");
      if (cursor) pageQuery = pageQuery.gt("device_token_hash", cursor);
      const { data: page, error: pageError } = await pageQuery
        .order("device_token_hash", { ascending: true })
        .limit(100);
      if (pageError) throw pageError;
      if (!page?.length) break;
      cursor = page[page.length - 1].device_token_hash;
      deviceCount += page.length;

      for (let index = 0; index < page.length; index += 20) {
        const batch = page.slice(index, index + 20) as PushDevice[];
        const outcomes = await Promise.all(batch.map(async (device) => {
          try {
            await webPush.sendNotification(
              { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth_token } },
              JSON.stringify({
                type: "release",
                title: "Smart Day has been updated",
                body: "A new version is ready. Open Smart Day to check it out.",
                tag: `smart-day-release:${version}`,
                version,
                url: "/tasks?update=1",
              }),
              { TTL: 604800, urgency: "normal" },
            );
            return "delivered" as const;
          } catch (error) {
            const statusCode = isRecord(error) && typeof error.statusCode === "number" ? error.statusCode : null;
            if (statusCode === 404 || statusCode === 410) {
              const { error: deleteError } = await admin
                .from("web_push_devices")
                .delete()
                .eq("device_token_hash", device.device_token_hash);
              if (deleteError) throw deleteError;
              return "expired" as const;
            }
            console.error("A Smart Day release push notification failed.", {
              deviceTokenHash: device.device_token_hash,
              error,
            });
            return "failed" as const;
          }
        }));
        deliveredCount += outcomes.filter((outcome) => outcome === "delivered").length;
        failedCount += outcomes.filter((outcome) => outcome === "failed").length;
      }
    }

    if (failedCount > 0) {
      return jsonResponse({
        message: "One or more release notifications could not be delivered.",
        version,
        deviceCount,
        deliveredCount,
        failedCount,
      }, 502);
    }

    const { error: logError } = await admin.from("web_push_release_announcements").insert({
      version,
      device_count: deviceCount,
      delivered_count: deliveredCount,
      failed_count: failedCount,
    });
    if (logError) {
      if (isRecord(logError) && logError.code === "23505") {
        return jsonResponse({ ok: true, duplicate: true, version });
      }
      throw logError;
    }

    return jsonResponse({ ok: true, version, deviceCount, deliveredCount, failedCount });
  } catch (error) {
    console.error("Could not send Smart Day release notifications.", error);
    return jsonResponse({ message: "Release notifications could not be delivered." }, 500);
  }
});
