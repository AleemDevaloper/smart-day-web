import type { Session } from "@supabase/supabase-js";
import type { AppData } from "./smartday";
import { getSupabaseClient, isSupabaseConfigured } from "./supabase";

const CLOUD_SESSION_KEY = "smartday-supabase-session-cache";
let authCacheListenerStarted = false;

export type CloudUser = {
  id: string;
  name: string;
  email: string;
};

export type CloudSession = {
  token: string;
  user: CloudUser;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sessionToCloudSession(session: Session): CloudSession {
  const email = session.user.email ?? "";
  const metadata = session.user.user_metadata;
  const metadataName = isRecord(metadata) && typeof metadata.name === "string" ? metadata.name : "";
  return {
    token: session.access_token,
    user: {
      id: session.user.id,
      name: metadataName || email.split("@")[0] || "Smart Day user",
      email,
    },
  };
}

function cacheCloudSession(session: CloudSession): void {
  localStorage.setItem(CLOUD_SESSION_KEY, JSON.stringify(session));
}

function clearCachedCloudSession(): void {
  localStorage.removeItem(CLOUD_SESSION_KEY);
}

function startAuthCacheListener(): void {
  if (authCacheListenerStarted || !isSupabaseConfigured()) return;
  authCacheListenerStarted = true;
  getSupabaseClient().auth.onAuthStateChange((_event, session) => {
    if (session) cacheCloudSession(sessionToCloudSession(session));
    else clearCachedCloudSession();
  });
}

export function getCloudSession(): CloudSession | null {
  try {
    startAuthCacheListener();
    const raw = localStorage.getItem(CLOUD_SESSION_KEY);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (
      !isRecord(value) ||
      typeof value.token !== "string" ||
      !isRecord(value.user) ||
      typeof value.user.id !== "string" ||
      typeof value.user.name !== "string" ||
      typeof value.user.email !== "string"
    ) {
      throw new Error("Saved Supabase account information is invalid.");
    }
    return {
      token: value.token,
      user: { id: value.user.id, name: value.user.name, email: value.user.email },
    };
  } catch (reason) {
    console.error("Could not read the Smart Day Supabase account.", reason);
    return null;
  }
}

export function saveCloudSession(session: CloudSession): void {
  cacheCloudSession(session);
}

export function clearCloudSession(): void {
  clearCachedCloudSession();
  if (!isSupabaseConfigured()) return;

  void getSupabaseClient().auth.signOut().then(({ error }) => {
    if (error) console.error("Could not sign out of Supabase.", error);
  }).catch((error: unknown) => {
    console.error("Could not sign out of Supabase.", error);
  });
}

export async function completeAuthRedirect(): Promise<CloudSession> {
  const { data, error } = await getSupabaseClient().auth.getSession();
  window.history.replaceState({}, document.title, window.location.pathname);
  if (error) throw error;
  if (!data.session) {
    throw new Error("This verification link is invalid or expired. Request a new confirmation email and try again.");
  }

  const session = sessionToCloudSession(data.session);
  cacheCloudSession(session);
  return session;
}

export async function registerCloudAccount(name: string, email: string, password: string): Promise<CloudSession | null> {
  const { data, error } = await getSupabaseClient().auth.signUp({
    email: email.trim().toLowerCase(),
    password,
    options: {
      data: { name: name.trim() },
      emailRedirectTo: import.meta.env.VITE_AUTH_REDIRECT_URL?.trim() ||
        `${window.location.origin}/auth/callback`,
    },
  });
  if (error) throw error;
  if (!data.session) return null;

  return sessionToCloudSession(data.session);
}

export async function loginCloudAccount(email: string, password: string): Promise<CloudSession> {
  const { data, error } = await getSupabaseClient().auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error) throw error;
  if (!data.session) throw new Error("Supabase did not return a signed-in session.");
  return sessionToCloudSession(data.session);
}

async function currentUserId(): Promise<string> {
  const { data, error } = await getSupabaseClient().auth.getUser();
  if (error) throw error;
  if (!data.user) throw new Error("Sign in to your Supabase account to use database storage.");
  return data.user.id;
}

export async function loadCloudData(_token: string): Promise<unknown | null> {
  const userId = await currentUserId();
  const { data, error } = await getSupabaseClient()
    .from("smartday_data")
    .select("data")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return data?.data ?? null;
}

export async function saveCloudData(
  _token: string,
  appData: AppData,
): Promise<{ data: AppData; updatedAt: string }> {
  const size = new TextEncoder().encode(JSON.stringify(appData)).byteLength;
  if (size > 2_000_000) throw new Error("Smart Day data cannot exceed 2 MB per account.");

  const userId = await currentUserId();
  const { data, error } = await getSupabaseClient()
    .from("smartday_data")
    .upsert({ user_id: userId, data: appData }, { onConflict: "user_id" })
    .select("data, updated_at")
    .single();
  if (error) throw error;
  return { data: data.data as AppData, updatedAt: data.updated_at };
}

export async function deleteCloudData(_token: string): Promise<{ message: string }> {
  const userId = await currentUserId();
  const { error } = await getSupabaseClient()
    .from("smartday_data")
    .delete()
    .eq("user_id", userId);
  if (error) throw error;
  return { message: "Smart Day database data deleted." };
}

export type AssistantMessage = { role: "user" | "assistant"; content: string };

export type WebPushScheduleItem = {
  id: string;
  title: string;
  body: string;
  at: number;
  repeatDaily?: boolean;
  clock?: string;
  timeZone?: string;
};

export type WebPushSubscription = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

async function invokeFunction<T>(name: string, options: {
  body?: Record<string, unknown>;
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
} = {}): Promise<T> {
  const { data, error } = await getSupabaseClient().functions.invoke(name, options);
  if (error) throw new Error(error.message);
  if (data === null) throw new Error(`Supabase function "${name}" returned no response.`);
  return data as T;
}

export function getWebPushPublicKey(): Promise<{ publicKey: string }> {
  return invokeFunction("push-vapid-key", { method: "GET" });
}

export function syncWebPushSchedule(
  deviceToken: string,
  subscription: WebPushSubscription,
  schedule: WebPushScheduleItem[],
): Promise<{ ok: boolean; scheduled: number; lastSyncedAt: string }> {
  return invokeFunction("push-sync", { body: { deviceToken, subscription, schedule } });
}

export function unsubscribeWebPushDevice(deviceToken: string): Promise<{ ok: boolean }> {
  return invokeFunction("push-unsubscribe", { body: { deviceToken } });
}

export function sendAssistantMessage(
  _token: string,
  messages: AssistantMessage[],
  context?: string,
): Promise<{ reply: string }> {
  return invokeFunction("assistant-chat", { body: { messages, ...(context ? { context } : {}) } });
}

export async function revokeCloudSession(): Promise<void> {
  try {
    const { error } = await getSupabaseClient().auth.signOut();
    if (error) throw error;
  } finally {
    clearCachedCloudSession();
  }
}
