import type { AppData } from "./smartday";

const CLOUD_SESSION_KEY = "smartday-cloud-session";

export type CloudUser = {
  id: number;
  name: string;
  email: string;
};

export type CloudSession = {
  token: string;
  user: CloudUser;
};

type CloudAuthResponse = CloudSession;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function apiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  if (import.meta.env.DEV) return "http://127.0.0.1:8000/api/v1";
  throw new Error("Database storage is not configured. Set VITE_API_BASE_URL to your Laravel API URL.");
}

export function getCloudSession(): CloudSession | null {
  try {
    const raw = localStorage.getItem(CLOUD_SESSION_KEY);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (
      !isRecord(value) ||
      typeof value.token !== "string" ||
      !isRecord(value.user) ||
      typeof value.user.id !== "number" ||
      typeof value.user.name !== "string" ||
      typeof value.user.email !== "string"
    ) {
      throw new Error("Saved database account information is invalid.");
    }
    return { token: value.token, user: { id: value.user.id, name: value.user.name, email: value.user.email } };
  } catch (reason) {
    console.error("Could not read the Smart Day database account.", reason);
    return null;
  }
}

export function saveCloudSession(session: CloudSession): void {
  localStorage.setItem(CLOUD_SESSION_KEY, JSON.stringify(session));
}

export function clearCloudSession(): void {
  localStorage.removeItem(CLOUD_SESSION_KEY);
}

async function request<T>(path: string, options: { method?: string; token?: string; body?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.token) headers.Authorization = `Bearer ${options.token}`;

  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl()}${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch (reason) {
    console.error("Could not reach the Smart Day database API.", reason);
    throw new Error("The database server could not be reached. Check the API URL and server status.");
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch (reason) {
    console.error("The Smart Day database API returned invalid JSON.", reason);
    throw new Error("The database server returned an unreadable response.");
  }

  if (!response.ok) {
    const message = isRecord(payload) && typeof payload.message === "string"
      ? payload.message
      : `The database request failed (${response.status}).`;
    const errors = isRecord(payload) && isRecord(payload.errors)
      ? Object.values(payload.errors).flat().filter((item): item is string => typeof item === "string")
      : [];
    throw new Error(errors.length ? `${message} ${errors.join(" ")}` : message);
  }

  return payload as T;
}

export function registerCloudAccount(name: string, email: string, password: string): Promise<CloudAuthResponse> {
  return request("/auth/register", {
    method: "POST",
    body: { name, email, password, password_confirmation: password },
  });
}

export function loginCloudAccount(email: string, password: string): Promise<CloudAuthResponse> {
  return request("/auth/login", { method: "POST", body: { email, password } });
}

export async function loadCloudData(token: string): Promise<unknown | null> {
  const response = await request<{ data: unknown | null }>("/smartday-data", { token });
  if (!isRecord(response) || !("data" in response)) {
    throw new Error("The database server returned an invalid Smart Day data response.");
  }
  return response.data;
}

export function saveCloudData(token: string, data: AppData): Promise<{ data: AppData; updatedAt: string }> {
  return request("/smartday-data", { method: "PUT", token, body: { data } });
}

export function deleteCloudData(token: string): Promise<{ message: string }> {
  return request("/smartday-data", { method: "DELETE", token });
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

export function getWebPushPublicKey(): Promise<{ publicKey: string }> {
  return request("/push/vapid-public-key");
}

export function syncWebPushSchedule(
  deviceToken: string,
  subscription: WebPushSubscription,
  schedule: WebPushScheduleItem[],
): Promise<{ ok: boolean; scheduled: number; lastSyncedAt: string }> {
  return request("/push/sync", {
    method: "POST",
    body: { deviceToken, subscription, schedule },
  });
}

export function unsubscribeWebPushDevice(deviceToken: string): Promise<{ ok: boolean }> {
  return request("/push/unsubscribe", {
    method: "POST",
    body: { deviceToken },
  });
}

export function sendAssistantMessage(
  token: string,
  messages: AssistantMessage[],
  context?: string,
): Promise<{ reply: string }> {
  return request("/assistant/chat", {
    method: "POST",
    token,
    body: { messages, ...(context ? { context } : {}) },
  });
}

export async function revokeCloudSession(): Promise<void> {
  const session = getCloudSession();
  try {
    if (session) await request("/auth/logout", { method: "POST", token: session.token });
  } finally {
    clearCloudSession();
  }
}
