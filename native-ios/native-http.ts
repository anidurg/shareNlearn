import { Capacitor, CapacitorHttp, registerPlugin } from "@capacitor/core";
import { nativeApiRequest } from "../src/native-api";

// Fixed production backend; never take the destination from a share or URL.
const PRODUCTION_ORIGIN = "https://share-n-learn.netlify.app";

export function requestFromIOS(path: string, accessToken: string, init?: RequestInit) {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "ios") {
    throw new Error("Native HTTP is available only inside the iOS app.");
  }
  return nativeApiRequest(CapacitorHttp, PRODUCTION_ORIGIN, path, accessToken, init);
}

type Session = { accessToken: string; refreshToken: string; expiresAt: number };
const storage = registerPlugin<{
  openAttachment(input: {key:string;ext:string;token:string} | {recordingPath:string;token:string}): Promise<void>;
  save(options: { refreshToken: string }): Promise<void>;
  load(): Promise<{ hasSession: boolean; refreshToken?: string }>;
  clear(): Promise<void>;
}>("NativeSession");
let session: Session | undefined;
let accountGeneration = 0;
let queue: Promise<unknown> = Promise.resolve();

function serialized<T>(operation: () => Promise<T>): Promise<T> {
  const next = queue.then(() => {
    if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "ios") {
      throw new Error("Native session requires iOS.");
    }
    return operation();
  });
  queue = next.catch(() => undefined);
  return next;
}

class GrantRejected extends Error {}
async function grant(kind: "password" | "refresh_token", data: Record<string, string>): Promise<Session> {
  const result = await CapacitorHttp.request({
    url: PRODUCTION_ORIGIN + "/.netlify/identity/token",
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    data: Object.entries({ grant_type: kind, ...data }).map(([key, value]) => encodeURIComponent(key) + "=" + encodeURIComponent(value)).join("&"), responseType: "json", disableRedirects: true,
  });
  if ([400, 401, 403].includes(result.status)) {
    // Report only fixed error categories, never response text or credentials.
    throw new GrantRejected("Session rejected.");
  }
  if (result.status !== 200) throw new Error("Identity temporarily unavailable.");
  const { access_token, refresh_token, expires_in } = result.data ?? {};
  if (typeof access_token !== "string" || !access_token || /\s/.test(access_token) ||
      typeof refresh_token !== "string" || !refresh_token || /\s/.test(refresh_token) ||
      typeof expires_in !== "number" || !Number.isFinite(expires_in) || expires_in <= 0) {
    throw new Error("Invalid Identity session.");
  }
  return { accessToken: access_token, refreshToken: refresh_token, expiresAt: Date.now() + expires_in * 1000 };
}

async function accept(next: Session): Promise<string> {
  // Persist rotated credentials before any further network request.
  await storage.save({ refreshToken: next.refreshToken });
  session = next;
  return next.accessToken;
}

export function signInFromIOS(email: string, password: string): Promise<string> {
  return serialized(async () => {
    if (!email.trim() || !password) throw new Error("Enter your email and password.");
    ++accountGeneration;
    session = undefined;
    await storage.clear();
    const next = await grant("password", { username: email.trim(), password });
    const token = await accept(next);
    return token;
  });
}

async function freshToken(force = false): Promise<string | null> {
  if (!force && session && session.expiresAt > Date.now() + 120000) return session.accessToken;
  const refreshToken = session?.refreshToken ?? (await storage.load()).refreshToken;
  session = undefined;
  if (!refreshToken) return null;
  try {
    return await accept(await grant("refresh_token", { refresh_token: refreshToken }));
  } catch (error) {
    if (error instanceof GrantRejected) {
      await storage.clear();
      return null;
    }
    throw error;
  }
}

export function restoreIOSSession(): Promise<boolean> {
  return serialized(async () => Boolean(await freshToken()));
}

// Use an already-valid session immediately, even while the feed is loading.
// Only token rotation and account changes must go through the session queue.
const pendingReads = new WeakMap<Session, Map<string, Promise<Response>>>();
async function readDestination(path: string, init?: RequestInit): Promise<Response> {
  const generation = accountGeneration;
  const owner = session && session.expiresAt > Date.now() + 120000
    ? session
    : await serialized(async () => (await freshToken()) ? session : undefined);
  if (generation !== accountGeneration || !owner || owner !== session) throw new Error("Sign in required.");
  let pending = pendingReads.get(owner);
  if (!pending) pendingReads.set(owner, pending = new Map());
  const existing = pending.get(path);
  if (!init && existing) return (await existing).clone();
  const request = fetchDestination(path, owner.accessToken, generation, init);
  if (!init) pending.set(path, request);
  try {
    const result = await request;
    return init ? result : result.clone();
  } finally {
    if (pending.get(path) === request) pending.delete(path);
  }
}

async function fetchDestination(path: string, token: string, generation: number, init?: RequestInit) {
  const response = await requestFromIOS(path, token, init);
  if (generation !== accountGeneration || !session) throw new Error("Session changed. Please retry.");
  if (response.status !== 401) return response;
  return serialized(async () => {
    if (generation !== accountGeneration || !session) throw new Error("Session changed. Please retry.");
    const next = session.accessToken === token ? await freshToken(true) : session.accessToken;
    return next ? requestFromIOS(path, next, init) : response;
  });
}

export function authenticatedIOSRequest(path: string, init?: RequestInit): Promise<Response> {
  if ((init?.method ?? "GET") === "GET" && /^\/api\/circles(?:\/\d+\/(?:categories|folders))?$/.test(path)) {
    return readDestination(path, init);
  }
  return serialized(async () => {
    const token = await freshToken();
    if (!token) throw new Error("Sign in required.");
    const response = await requestFromIOS(path, token, init);
    if (response.status !== 401) return response;
    const renewed = await freshToken(true);
    return renewed ? requestFromIOS(path, renewed, init) : response;
  });
}

export function logoutFromIOS(): Promise<boolean> {
  return serialized(async () => {
    const token = session?.accessToken;
    ++accountGeneration;
    session = undefined;
    await storage.clear();
    // Local logout is complete even when the remote service is unavailable.
    if (token) {
      try {
        const response = await CapacitorHttp.request({
          url: PRODUCTION_ORIGIN + "/.netlify/identity/logout",
          method: "POST", headers: { Authorization: "Bearer " + token },
          responseType: "text", disableRedirects: true,
        });
        if (response.status < 200 || response.status >= 300) throw new Error();
      } catch {
        return false;
      }
    }
    return true;
  });
}

export function currentMember() {
  return serialized(async () => {
    const token = await freshToken();
    if (!token) throw new Error("Session expired");
    const result = await CapacitorHttp.get({
      url: PRODUCTION_ORIGIN + "/.netlify/identity/user", disableRedirects: true,
      headers: { Authorization: "Bearer " + token },
    });
    const member = result.data;
    if (result.status !== 200 || !member?.id) throw new Error("Member unavailable");
    return { id: member.id, email: member.email, name: member.user_metadata?.full_name };
  });
}

export function openAttachment(key:string, ext:string) {
  return serialized(async () => {
    const token = await freshToken();
    if (!token) throw new Error("Sign in required");
    await storage.openAttachment({key,ext,token});
  });
}

export async function playRecording(recordingPath: string) {
  if (!/^\/api\/(audio\/[1-9]\d{0,15}|shared\/[A-Za-z0-9_-]{8,256}\/audio)$/.test(recordingPath)) {
    throw new Error("Invalid recording");
  }
  const token = session && session.expiresAt > Date.now() + 120000
    ? session.accessToken : await serialized(() => freshToken());
  if (!token) throw new Error("Sign in required");
  await storage.openAttachment({recordingPath, token});
}
