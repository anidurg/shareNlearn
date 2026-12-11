export type NativeAuth = {
  openAttachment(key:string, ext:string): Promise<void>;
  googleAvailable(): Promise<boolean>;
  googleSignIn(): Promise<void>;
  currentMember(): Promise<import("@netlify/identity").User>;
  signInFromIOS(email: string, password: string): Promise<string>;
  restoreIOSSession(): Promise<boolean>;
  authenticatedIOSRequest(path: string, init?: RequestInit): Promise<Response>;
  logoutFromIOS(): Promise<boolean>;
};

export function isNativeIOS(): boolean {
  if (typeof window === "undefined") return false;
  const bridge = (window as Window & { Capacitor?: { isNativePlatform(): boolean; getPlatform(): string } }).Capacitor;
  return window.location.protocol === "capacitor:" && window.location.hostname === "localhost" &&
    bridge?.isNativePlatform() === true && bridge.getPlatform() === "ios";
}

export async function adapter(): Promise<NativeAuth> {
  if (!isNativeIOS()) throw new Error("Native iOS required");
  const url = new URL("/native-http.js", window.location.href).href;
  return import(/* @vite-ignore */ url);
}
