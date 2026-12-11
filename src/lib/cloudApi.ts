import type { Session } from "@supabase/supabase-js";
import type { AppData } from "./smartday";
import { getSupabaseClient, isSupabaseConfigured } from "./supabase";

const CLOUD_SESSION_KEY = "smartday-supabase-session-cache";
let authCacheListenerStarted = false;
const signedChatAttachmentUrlCache = new Map<string, { url: string; expiresAt: number }>();

export type CloudUser = {
  id: string;
  name: string;
  email: string;
};

export type CloudSession = {
  token: string;
  user: CloudUser;
};

export const profileAvatarPresets = {
  sun: "☀️",
  leaf: "🌿",
  moon: "🌙",
  sparkle: "✨",
  mountain: "⛰️",
  flower: "🌼",
} as const;

export type ProfileAvatarPreset = keyof typeof profileAvatarPresets;

export type PublicProfile = {
  userId: string;
  displayName: string;
  about: string;
  avatarPreset: ProfileAvatarPreset;
  avatarPath: string | null;
  avatarUrl: string | null;
};

export type ChatRequest = {
  id: string;
  senderId: string;
  recipientId: string;
  status: "pending" | "accepted" | "rejected";
  createdAt: string;
  otherProfile: PublicProfile;
};

export type ChatMessage = {
  id: string;
  requestId: string;
  senderId: string;
  body: string;
  createdAt: string;
  attachmentName: string | null;
  attachmentType: string | null;
  attachmentUrl: string | null;
};

type PublicProfileRow = {
  user_id: string;
  display_name: string;
  about: string;
  avatar_preset: ProfileAvatarPreset;
  avatar_path: string | null;
};

type ChatRequestRow = {
  id: string;
  sender_id: string;
  recipient_id: string;
  status: ChatRequest["status"];
  created_at: string;
};

type PublicProfileInput = {
  displayName: string;
  about: string;
  avatarPreset: ProfileAvatarPreset;
  avatarPath: string | null;
};

const signedAvatarUrlCache = new Map<string, { url: string; expiresAt: number }>();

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

export async function loginWithCloudProvider(provider: "google" | "apple"): Promise<void> {
  const { data, error } = await getSupabaseClient().auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: import.meta.env.VITE_AUTH_REDIRECT_URL?.trim() ||
        `${window.location.origin}/auth/callback`,
    },
  });
  if (error) throw error;
  if (!data.url) throw new Error(`Supabase could not start ${provider === "apple" ? "Apple" : "Google"} sign-in.`);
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

async function publicProfileWithAvatar(row: PublicProfileRow): Promise<PublicProfile> {
  let avatarUrl: string | null = null;
  if (row.avatar_path) {
    const cached = signedAvatarUrlCache.get(row.avatar_path);
    if (cached && cached.expiresAt > Date.now()) {
      avatarUrl = cached.url;
    } else {
      const { data, error } = await getSupabaseClient()
        .storage
        .from("profile-avatars")
        .createSignedUrl(row.avatar_path, 3600);
      if (error) throw error;
      avatarUrl = data.signedUrl;
      signedAvatarUrlCache.set(row.avatar_path, { url: avatarUrl, expiresAt: Date.now() + 55 * 60 * 1000 });
    }
  }
  return {
    userId: row.user_id,
    displayName: row.display_name,
    about: row.about,
    avatarPreset: row.avatar_preset,
    avatarPath: row.avatar_path,
    avatarUrl,
  };
}

export async function loadMyPublicProfile(): Promise<PublicProfile> {
  const userId = await currentUserId();
  const client = getSupabaseClient();
  const columns = "user_id, display_name, about, avatar_preset, avatar_path";
  const { data, error } = await client
    .from("public_profiles")
    .select(columns)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;

  if (data) return publicProfileWithAvatar(data as PublicProfileRow);

  const { data: authData, error: authError } = await client.auth.getUser();
  if (authError) throw authError;
  const email = authData.user.email ?? "";
  const metadataName = authData.user.user_metadata.name;
  const displayName = typeof metadataName === "string" && metadataName.trim()
    ? metadataName.trim().slice(0, 70)
    : (email.split("@")[0] || "Smart Day user").slice(0, 70);
  const { data: created, error: createError } = await client
    .from("public_profiles")
    .upsert({
      user_id: userId,
      display_name: displayName,
      about: "",
      avatar_preset: "sparkle",
      avatar_path: null,
    }, { onConflict: "user_id" })
    .select(columns)
    .single();
  if (createError) throw createError;
  return publicProfileWithAvatar(created as PublicProfileRow);
}

export async function saveMyPublicProfile(profile: PublicProfileInput): Promise<PublicProfile> {
  const userId = await currentUserId();
  const displayName = profile.displayName.trim();
  const about = profile.about.trim();
  if (!displayName || displayName.length > 70) throw new Error("Your display name must be between 1 and 70 characters.");
  if (about.length > 240) throw new Error("Your About text must be 240 characters or fewer.");
  if (!Object.prototype.hasOwnProperty.call(profileAvatarPresets, profile.avatarPreset)) throw new Error("Choose one of the available avatars.");
  if (profile.avatarPath && !new RegExp(`^${userId}/[A-Za-z0-9-]+$`).test(profile.avatarPath)) {
    throw new Error("The selected profile image is invalid.");
  }

  const client = getSupabaseClient();
  const { data: previousProfile, error: previousError } = await client
    .from("public_profiles")
    .select("avatar_path")
    .eq("user_id", userId)
    .maybeSingle();
  if (previousError) throw previousError;

  const { data, error } = await client
    .from("public_profiles")
    .upsert({
      user_id: userId,
      display_name: displayName,
      about,
      avatar_preset: profile.avatarPreset,
      avatar_path: profile.avatarPath,
    }, { onConflict: "user_id" })
    .select("user_id, display_name, about, avatar_preset, avatar_path")
    .single();
  if (error) throw error;
  const previousAvatarPath = previousProfile?.avatar_path;
  if (previousAvatarPath && previousAvatarPath !== profile.avatarPath) {
    const { error: removeError } = await client.storage.from("profile-avatars").remove([previousAvatarPath]);
    if (removeError) throw removeError;
  }
  return publicProfileWithAvatar(data as PublicProfileRow);
}

export async function uploadMyProfileAvatar(file: File, profile: PublicProfileInput): Promise<PublicProfile> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("Choose a JPG, PNG, or WebP profile image.");
  }
  if (!file.size || file.size > 2_000_000) {
    throw new Error("Choose a profile image smaller than 2 MB.");
  }

  const userId = await currentUserId();
  const path = `${userId}/${crypto.randomUUID()}`;
  const { error: uploadError } = await getSupabaseClient()
    .storage
    .from("profile-avatars")
    .upload(path, file, { cacheControl: "3600", contentType: file.type, upsert: true });
  if (uploadError) throw uploadError;
  return saveMyPublicProfile({ ...profile, avatarPath: path });
}

export async function searchPublicProfiles(query: string): Promise<PublicProfile[]> {
  const term = query.trim();
  if (term.length < 2) return [];
  const userId = await currentUserId();
  const { data, error } = await getSupabaseClient()
    .from("public_profiles")
    .select("user_id, display_name, about, avatar_preset, avatar_path")
    .ilike("display_name", `%${term}%`)
    .neq("user_id", userId)
    .order("display_name")
    .limit(30);
  if (error) throw error;
  return Promise.all((data as PublicProfileRow[]).map(publicProfileWithAvatar));
}

export async function loadChatRequests(): Promise<ChatRequest[]> {
  const userId = await currentUserId();
  const { data, error } = await getSupabaseClient()
    .from("chat_requests")
    .select("id, sender_id, recipient_id, status, created_at")
    .or(`sender_id.eq.${userId},recipient_id.eq.${userId}`)
    .order("created_at", { ascending: false });
  if (error) throw error;

  const rows = data as ChatRequestRow[];
  const profileIds = [...new Set(rows.map((request) =>
    request.sender_id === userId ? request.recipient_id : request.sender_id
  ))];
  if (!profileIds.length) return [];

  const { data: profiles, error: profileError } = await getSupabaseClient()
    .from("public_profiles")
    .select("user_id, display_name, about, avatar_preset, avatar_path")
    .in("user_id", profileIds);
  if (profileError) throw profileError;
  const profileMap = new Map<string, PublicProfile>();
  await Promise.all((profiles as PublicProfileRow[]).map(async (row) => {
    profileMap.set(row.user_id, await publicProfileWithAvatar(row));
  }));
  return rows.map((request) => {
    const otherId = request.sender_id === userId ? request.recipient_id : request.sender_id;
    const otherProfile = profileMap.get(otherId);
    if (!otherProfile) throw new Error("A chat participant profile could not be loaded.");
    return {
      id: request.id,
      senderId: request.sender_id,
      recipientId: request.recipient_id,
      status: request.status,
      createdAt: request.created_at,
      otherProfile,
    };
  });
}

export async function sendChatRequest(recipientId: string): Promise<void> {
  const userId = await currentUserId();
  if (recipientId === userId) throw new Error("You cannot send a chat request to yourself.");
  const { error } = await getSupabaseClient()
    .from("chat_requests")
    .insert({ sender_id: userId, recipient_id: recipientId });
  if (error) throw error;
}

export async function respondToChatRequest(requestId: string, status: "accepted" | "rejected"): Promise<void> {
  const { error } = await getSupabaseClient()
    .from("chat_requests")
    .update({ status })
    .eq("id", requestId)
    .select("id")
    .single();
  if (error) throw error;
}

export async function loadChatMessages(requestId: string): Promise<ChatMessage[]> {
  const { data, error } = await getSupabaseClient()
    .from("chat_messages")
    .select("id, request_id, sender_id, body, created_at, attachment_path, attachment_name, attachment_type")
    .eq("request_id", requestId)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  const rows = (data as {
    id: string;
    request_id: string;
    sender_id: string;
    body: string;
    created_at: string;
    attachment_path: string | null;
    attachment_name: string | null;
    attachment_type: string | null;
  }[]).reverse();
  return Promise.all(rows.map(async (message) => {
    let attachmentUrl: string | null = null;
    if (message.attachment_path) {
      const cached = signedChatAttachmentUrlCache.get(message.attachment_path);
      if (cached && cached.expiresAt > Date.now()) {
        attachmentUrl = cached.url;
      } else {
        const { data: signedUrl, error: signedUrlError } = await getSupabaseClient()
          .storage.from("chat-attachments")
          .createSignedUrl(message.attachment_path, 3600);
        if (signedUrlError) throw signedUrlError;
        attachmentUrl = signedUrl.signedUrl;
        signedChatAttachmentUrlCache.set(message.attachment_path, {
          url: attachmentUrl,
          expiresAt: Date.now() + 55 * 60 * 1000,
        });
      }
    }
    return {
      id: message.id,
      requestId: message.request_id,
      senderId: message.sender_id,
      body: message.body,
      createdAt: message.created_at,
      attachmentName: message.attachment_name,
      attachmentType: message.attachment_type,
      attachmentUrl,
    };
  }));
}

export async function sendChatMessage(requestId: string, body: string): Promise<void> {
  const content = body.trim();
  if (!content || content.length > 4000) throw new Error("Messages must be between 1 and 4000 characters.");
  const userId = await currentUserId();
  const { data, error } = await getSupabaseClient()
    .from("chat_messages")
    .insert({ request_id: requestId, sender_id: userId, body: content })
    .select("id")
    .single();
  if (error) throw error;
  await notifyChatRecipient(requestId, data.id);
}

export async function sendChatAttachment(requestId: string, file: File, caption = ""): Promise<void> {
  const maxFileSize = 25 * 1024 * 1024;
  if (!file.size || file.size > maxFileSize) {
    throw new Error("Choose a file smaller than 25 MB.");
  }
  const content = caption.trim();
  if (content.length > 4000) throw new Error("Captions must be no longer than 4000 characters.");

  const userId = await currentUserId();
  const safeName = file.name.replace(/[\\/:*?"<>|]/g, "_").slice(0, 120) || "attachment";
  const path = `${requestId}/${userId}/${crypto.randomUUID()}-${safeName}`;
  const storage = getSupabaseClient().storage.from("chat-attachments");
  const { error: uploadError } = await storage.upload(path, file, {
    cacheControl: "3600",
    contentType: file.type || "application/octet-stream",
    upsert: false,
  });
  if (uploadError) throw uploadError;

  try {
    const { data, error } = await getSupabaseClient()
      .from("chat_messages")
      .insert({
        request_id: requestId,
        sender_id: userId,
        body: content,
        attachment_path: path,
        attachment_name: safeName,
        attachment_type: file.type || "application/octet-stream",
        attachment_size: file.size,
      })
      .select("id")
      .single();
    if (error) throw error;
    await notifyChatRecipient(requestId, data.id);
  } catch (error) {
    const { error: removeError } = await storage.remove([path]);
    if (removeError) console.error("Could not remove an unsent chat attachment.", removeError);
    throw error;
  }
}

async function notifyChatRecipient(requestId: string, messageId: string): Promise<void> {
  const { error } = await getSupabaseClient().functions.invoke("chat-notify", {
    body: { requestId, messageId },
  });
  if (error) {
    console.error("The chat message was sent, but its push notification could not be delivered.", error);
  }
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
