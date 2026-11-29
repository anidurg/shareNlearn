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
