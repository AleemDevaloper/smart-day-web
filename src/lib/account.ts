const ACCOUNT_KEY = "smartday-local-account";
const SESSION_KEY = "smartday-local-session";
const HASH_ITERATIONS = 120_000;

type StoredAccount = {
  name: string;
  email: string;
  salt: string;
  passwordHash: string;
};

export type LocalAccount = Pick<StoredAccount, "name" | "email">;

function isStoredAccount(value: unknown): value is StoredAccount {
  if (typeof value !== "object" || value === null) return false;
  return (
    "name" in value &&
    typeof value.name === "string" &&
    "email" in value &&
    typeof value.email === "string" &&
    "salt" in value &&
    typeof value.salt === "string" &&
    "passwordHash" in value &&
    typeof value.passwordHash === "string"
  );
}

function readAccount(): StoredAccount | null {
  const raw = localStorage.getItem(ACCOUNT_KEY);
  if (!raw) return null;

  const account: unknown = JSON.parse(raw);
  if (!isStoredAccount(account)) {
    throw new Error("Saved local account data is invalid. Clear this browser's Smart Day site data to continue.");
  }
  return account;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  return Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
}

async function hashPassword(password: string, salt: Uint8Array): Promise<Uint8Array> {
  if (!globalThis.crypto?.subtle) {
    throw new Error("Secure password storage requires HTTPS or localhost in a supported browser.");
  }
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const saltBuffer = new ArrayBuffer(salt.byteLength);
  new Uint8Array(saltBuffer).set(salt);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: saltBuffer, iterations: HASH_ITERATIONS, hash: "SHA-256" },
    key,
    256,
  );
  return new Uint8Array(bits);
}

export function getLocalAccount(): LocalAccount | null {
  const account = readAccount();
  return account ? { name: account.name, email: account.email } : null;
}

export function hasLocalSession(): boolean {
  const account = readAccount();
  return !!account && localStorage.getItem(SESSION_KEY) === account.email;
}

export async function createLocalAccount(name: string, email: string, password: string): Promise<void> {
  if (readAccount()) throw new Error("A local account already exists on this browser. Please log in instead.");
  if (!globalThis.crypto?.getRandomValues) throw new Error("This browser cannot securely create a local account.");

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const passwordHash = await hashPassword(password, salt);
  const account: StoredAccount = {
    name: name.trim(),
    email: email.trim().toLowerCase(),
    salt: bytesToBase64(salt),
    passwordHash: bytesToBase64(passwordHash),
  };
  localStorage.setItem(ACCOUNT_KEY, JSON.stringify(account));
  localStorage.setItem(SESSION_KEY, account.email);
}

export async function loginLocalAccount(email: string, password: string): Promise<void> {
  const account = readAccount();
  if (!account || account.email !== email.trim().toLowerCase()) {
    throw new Error("No matching local account was found.");
  }

  const candidate = await hashPassword(password, base64ToBytes(account.salt));
  const expected = base64ToBytes(account.passwordHash);
  if (candidate.length !== expected.length || candidate.some((value, index) => value !== expected[index])) {
    throw new Error("The password is incorrect.");
  }
  localStorage.setItem(SESSION_KEY, account.email);
}

export function logoutLocalAccount(): void {
  localStorage.removeItem(SESSION_KEY);
}

export function deleteLocalAccount(): void {
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(ACCOUNT_KEY);
}
