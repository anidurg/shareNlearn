import { Capacitor, CapacitorHttp, registerPlugin } from "@capacitor/core";
import { nativeApiRequest } from "../src/native-api";

// Fixed development backend; never take the destination from a share or URL.
const TEST_ORIGIN = "https://share-n-learn-ios-test.netlify.app";

export function requestFromIOS(path: string, accessToken: string, init?: RequestInit) {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "ios") {
    throw new Error("Native HTTP is available only inside the iOS app.");
  }
  return nativeApiRequest(CapacitorHttp, TEST_ORIGIN, path, accessToken, init);
}

type Session = { accessToken: string; refreshToken: string; expiresAt: number };
const storage = registerPlugin<{
  openAttachment(input: {key:string;ext:string;token:string}): Promise<void>;
  googleLogin(): Promise<{refreshToken:string}>;
  save(options: { refreshToken: string }): Promise<void>;
  load(): Promise<{ hasSession: boolean; refreshToken?: string }>;
  clear(): Promise<void>;
}>("NativeSession");
let session: Session | undefined;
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

let loginStage = "not started";
export function nativeLoginDiagnostic() { return loginStage; }
class GrantRejected extends Error {}
async function grant(kind: "password" | "refresh_token", data: Record<string, string>): Promise<Session> {
  loginStage = "identity transport";
  const result = await CapacitorHttp.request({
    url: TEST_ORIGIN + "/.netlify/identity/token",
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    data: Object.entries({ grant_type: kind, ...data }).map(([key, value]) => encodeURIComponent(key) + "=" + encodeURIComponent(value)).join("&"), responseType: "json", disableRedirects: true,
  });
  loginStage = [400, 401, 403, 404, 422, 429, 500, 502, 503].includes(result.status) ? "identity HTTP " + result.status : "identity response";
  if ([400, 401, 403].includes(result.status)) {
    // Report only fixed error categories, never response text or credentials.
    const allowed = ["invalid_grant", "invalid_request", "invalid_credentials",
      "unsupported_grant_type", "unauthorized_client", "invalid_client", "access_denied"];
    const code = [result.data?.error, result.data?.error_code]
      .find(value => typeof value === "string" && allowed.includes(value));
    loginStage += " " + (code ?? "unknown");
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
    loginStage = "input validation";
    if (!email.trim() || !password) throw new Error("Enter your email and password.");
    session = undefined;
    loginStage = "keychain clear";
    await storage.clear();
    const next = await grant("password", { username: email.trim(), password });
    loginStage = "server verification";
    const probe = await requestFromIOS("/api/native-auth-probe", next.accessToken);
    if (!probe.ok || (await probe.json()).authenticated !== true) {
      throw new Error("Native session verification failed.");
    }
    loginStage = "keychain save";
    const token = await accept(next);
    loginStage = "complete";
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

export function authenticatedIOSRequest(path: string, init?: RequestInit): Promise<Response> {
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
    session = undefined;
    await storage.clear();
    // Local logout is complete even when the remote service is unavailable.
    if (token) {
      try {
        const response = await CapacitorHttp.request({
          url: TEST_ORIGIN + "/.netlify/identity/logout",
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

const previewUpload = registerPlugin<{uploadPreviewVideo(options: {id:string;circle:string;category:string;folder:string;title:string;note:string;token:string}):Promise<{stored:boolean}>}>("NativeSession");
export function uploadPreviewVideo(details: {id:string;circle:string;category:string;folder:string;title:string;note:string}): Promise<{stored:boolean}> {
  return serialized(async () => {
    const token = await freshToken();
    if (!token) throw new Error("Sign in required");
    return previewUpload.uploadPreviewVideo({...details,token});
  });
}

export function googleAvailable() {
  return CapacitorHttp.get({ url: TEST_ORIGIN + "/.netlify/identity/settings", disableRedirects: true })
    .then(r => r.status === 200 && r.data?.external?.google === true);
}

export function googleSignIn() {
  return serialized(async () => {
    const { refreshToken } = await storage.googleLogin();
    const next = await grant("refresh_token", { refresh_token: refreshToken });
    const probe = await requestFromIOS("/api/native-auth-probe", next.accessToken);
    if (!probe.ok || !(await probe.json()).authenticated) throw new Error("Login failed");
    await accept(next);
  });
}

export function currentMember() {
  return serialized(async () => {
    const token = await freshToken();
    if (!token) throw new Error("Session expired");
    const result = await CapacitorHttp.get({
      url: TEST_ORIGIN + "/.netlify/identity/user", disableRedirects: true,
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
