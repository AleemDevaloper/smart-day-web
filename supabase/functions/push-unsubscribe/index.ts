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
    const admin = createSupabaseAdmin();
    const authorization = request.headers.get("authorization");
    const accessToken = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!accessToken) return jsonResponse({ message: "Authentication is required." }, 401);
    const { data: authData, error: authError } = await admin.auth.getUser(accessToken);
    if (authError || !authData.user) return jsonResponse({ message: "The session is invalid or expired." }, 401);
    const { error } = await admin
      .from("web_push_devices")
      .delete()
      .eq("device_token_hash", deviceTokenHash)
      .eq("user_id", authData.user.id);
    if (error) throw error;
    return jsonResponse({ ok: true });
  } catch (error) {
    console.error("Could not remove the Smart Day push subscription.", error);
    return jsonResponse({ message: "The background push subscription could not be removed." }, 500);
  }
});
