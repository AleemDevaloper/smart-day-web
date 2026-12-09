import { corsHeaders, jsonResponse, preflightResponse } from "../_shared/cors.ts";

Deno.serve((request) => {
  if (request.method === "OPTIONS") return preflightResponse();
  if (request.method !== "GET") return jsonResponse({ message: "Method not allowed." }, 405);

  const publicKey = Deno.env.get("WEB_PUSH_VAPID_PUBLIC_KEY");
  const privateKey = Deno.env.get("WEB_PUSH_VAPID_PRIVATE_KEY");
  const subject = Deno.env.get("WEB_PUSH_VAPID_SUBJECT");
  if (!publicKey || !privateKey || !subject) {
    return jsonResponse({ message: "Background notifications are not configured in Supabase." }, 503);
  }
  return new Response(JSON.stringify({ publicKey }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
