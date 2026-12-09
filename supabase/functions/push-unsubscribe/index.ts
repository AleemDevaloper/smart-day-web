import { jsonResponse, preflightResponse } from "../_shared/cors.ts";
import { createSupabaseAdmin } from "../_shared/supabaseAdmin.ts";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function hashDeviceToken(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return preflightResponse();
  if (request.method !== "POST") return jsonResponse({ message: "Method not allowed." }, 405);

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return jsonResponse({ message: "The unsubscribe request is not valid JSON." }, 400);
  }
  if (!isRecord(payload) || typeof payload.deviceToken !== "string" || !/^[a-f0-9]{64}$/i.test(payload.deviceToken)) {
    return jsonResponse({ message: "The device token is invalid." }, 422);
  }

  try {
    const deviceTokenHash = await hashDeviceToken(payload.deviceToken);
    const { error } = await createSupabaseAdmin()
      .from("web_push_devices")
      .delete()
      .eq("device_token_hash", deviceTokenHash);
    if (error) throw error;
    return jsonResponse({ ok: true });
  } catch (error) {
    console.error("Could not remove the Smart Day push subscription.", error);
    return jsonResponse({ message: "The background push subscription could not be removed." }, 500);
  }
});
