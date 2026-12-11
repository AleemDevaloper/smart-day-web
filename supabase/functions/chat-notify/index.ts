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

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return jsonResponse({ message: "The chat notification request is not valid JSON." }, 400);
  }
  if (!isRecord(payload) || typeof payload.requestId !== "string" || typeof payload.messageId !== "string") {
    return jsonResponse({ message: "The chat notification request is invalid." }, 422);
  }

  try {
    const authorization = request.headers.get("authorization");
    const accessToken = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!accessToken) return jsonResponse({ message: "Authentication is required." }, 401);

    const admin = createSupabaseAdmin();
    const { data: authData, error: authError } = await admin.auth.getUser(accessToken);
    if (authError || !authData.user) return jsonResponse({ message: "The session is invalid or expired." }, 401);
    const senderId = authData.user.id;

    const { data: message, error: messageError } = await admin
      .from("chat_messages")
      .select("id, request_id, sender_id, body, attachment_name, attachment_type")
      .eq("id", payload.messageId)
      .eq("request_id", payload.requestId)
      .eq("sender_id", senderId)
      .single();
    if (messageError) throw messageError;

    const { data: conversation, error: conversationError } = await admin
      .from("chat_requests")
      .select("id, sender_id, recipient_id, status")
      .eq("id", message.request_id)
      .eq("status", "accepted")
      .single();
    if (conversationError) throw conversationError;
    if (conversation.sender_id !== senderId && conversation.recipient_id !== senderId) {
      return jsonResponse({ message: "You are not a member of this conversation." }, 403);
    }

    const recipientId = conversation.sender_id === senderId ? conversation.recipient_id : conversation.sender_id;
    const { data: devices, error: devicesError } = await admin
      .from("web_push_devices")
      .select("device_token_hash, endpoint, p256dh, auth_token")
      .eq("user_id", recipientId);
    if (devicesError) throw devicesError;
    if (!devices?.length) return jsonResponse({ ok: true, delivered: 0 });

    const publicKey = Deno.env.get("WEB_PUSH_VAPID_PUBLIC_KEY");
    const privateKey = Deno.env.get("WEB_PUSH_VAPID_PRIVATE_KEY");
    const subject = Deno.env.get("WEB_PUSH_VAPID_SUBJECT");
    if (!publicKey || !privateKey || !subject) {
      console.error("Web Push VAPID configuration is incomplete.");
      return jsonResponse({ message: "Web Push is not configured." }, 503);
    }
    webPush.setVapidDetails(subject, publicKey, privateKey);

    const { data: profile, error: profileError } = await admin
      .from("public_profiles")
      .select("display_name")
      .eq("user_id", senderId)
      .maybeSingle();
    if (profileError) throw profileError;

    const body = message.body ||
      (message.attachment_type?.startsWith("audio/")
        ? "Sent a voice message."
        : message.attachment_name ? `Sent a file: ${message.attachment_name}` : "You received a new message.");
    let delivered = 0;
    let failed = false;
    for (const device of devices as PushDevice[]) {
      try {
        await webPush.sendNotification(
          { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth_token } },
          JSON.stringify({
            type: "chat",
            title: profile?.display_name || "New Smart Day message",
            body: body.slice(0, 240),
            tag: `chat:${message.id}`,
            requestId: message.request_id,
            url: `/messages?chat=${encodeURIComponent(message.request_id)}`,
          }),
          { TTL: 300, urgency: "high" },
        );
        delivered++;
      } catch (error) {
        const statusCode = isRecord(error) && typeof error.statusCode === "number" ? error.statusCode : null;
        if (statusCode === 404 || statusCode === 410) {
          const { error: deleteError } = await admin
            .from("web_push_devices")
            .delete()
            .eq("device_token_hash", device.device_token_hash);
          if (deleteError) throw deleteError;
        } else {
          failed = true;
          console.error("A Smart Day chat push notification failed.", error);
        }
      }
    }
    if (failed) return jsonResponse({ message: "One or more chat notifications could not be delivered." }, 502);
    return jsonResponse({ ok: true, delivered });
  } catch (error) {
    console.error("Could not send Smart Day chat notifications.", error);
    return jsonResponse({ message: "Chat notifications could not be delivered." }, 500);
  }
});
