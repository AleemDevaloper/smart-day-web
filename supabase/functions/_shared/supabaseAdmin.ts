import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function getSupabasePublishableKey(): string {
  const legacyKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (legacyKey) return legacyKey;

  try {
    const keys: unknown = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}");
    if (isRecord(keys) && typeof keys.default === "string") return keys.default;
  } catch (error) {
    console.error("Could not read the Supabase publishable key configuration.", error);
  }
  throw new Error("The Supabase publishable key is not available to this function.");
}

export function createSupabaseAdmin(): SupabaseClient {
  const url = Deno.env.get("SUPABASE_URL");
  if (!url) throw new Error("SUPABASE_URL is not configured for this function.");

  let secretKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!secretKey) {
    try {
      const keys: unknown = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
      if (isRecord(keys) && typeof keys.default === "string") secretKey = keys.default;
    } catch (error) {
      console.error("Could not read the Supabase secret key configuration.", error);
    }
  }
  if (!secretKey) throw new Error("The Supabase secret key is not available to this function.");

  return createClient(url, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
