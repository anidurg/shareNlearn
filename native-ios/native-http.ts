import { Capacitor, CapacitorHttp } from "@capacitor/core";
import { nativeApiRequest } from "../src/native-api";

// Fixed development backend; never take the destination from a share or URL.
const PREVIEW_ORIGIN = "https://deploy-preview-7--share-n-learn.netlify.app";

export function requestFromIOS(path: string, accessToken: string, init?: RequestInit) {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "ios") {
    throw new Error("Native HTTP is available only inside the iOS app.");
  }
  return nativeApiRequest(CapacitorHttp, PREVIEW_ORIGIN, path, accessToken, init);
}

// Prototype session stays in memory only. No password or token is persisted.
// The GoTrue password grant is sent to the fixed Identity endpoint.
export async function signInFromIOS(email: string, password: string): Promise<string> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "ios") {
    throw new Error("Native login requires iOS.");
  }
  if (!email.trim() || !password) throw new Error("Enter your email and password.");
  const result = await CapacitorHttp.request({
    url: PREVIEW_ORIGIN + "/.netlify/identity/token?grant_type=password",
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    data: { email: email.trim(), password },
    responseType: "json",
    disableRedirects: true,
  });
  if (result.status !== 200) throw new Error("Sign-in failed. Check your credentials or try again.");
  const token = result.data?.access_token;
  if (typeof token !== "string" || !token || /\s/.test(token)) {
    throw new Error("Identity did not return a usable session.");
  }
  const probe = await requestFromIOS("/api/native-auth-probe", token);
  if (!probe.ok || (await probe.json()).authenticated !== true) {
    throw new Error("Native session verification failed.");
  }
  return token;
}
