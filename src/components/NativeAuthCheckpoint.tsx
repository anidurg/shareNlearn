import { useEffect, useState, type FormEvent } from "react";

type NativeAuth = {
  signInFromIOS(email: string, password: string): Promise<string>;
  restoreIOSSession(): Promise<boolean>;
  authenticatedIOSRequest(path: string): Promise<Response>;
  logoutFromIOS(): Promise<boolean>;
};

export function isNativeIOS(): boolean {
  const bridge = (window as Window & { Capacitor?: { isNativePlatform(): boolean; getPlatform(): string } }).Capacitor;
  return window.location.protocol === "capacitor:" && window.location.hostname === "localhost" &&
    bridge?.isNativePlatform() === true && bridge.getPlatform() === "ios";
}

async function adapter(): Promise<NativeAuth> {
  if (!isNativeIOS()) throw new Error("Native iOS required");
  const url = new URL("/native-http.js", window.location.href).href;
  return import(/* @vite-ignore */ url);
}

async function verify(auth: NativeAuth): Promise<boolean> {
  if (!(await auth.restoreIOSSession())) return false;
  const response = await auth.authenticatedIOSRequest("/api/native-auth-probe");
  if (!response.ok || (await response.json()).authenticated !== true) {
    await auth.logoutFromIOS();
    return false;
  }
  return true;
}

export function NativeAuthCheckpoint() {
  const [signedIn, setSignedIn] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    adapter().then(verify).then(value => {
      if (active) setSignedIn(value);
    }).catch(() => {
      if (active) setError("Unable to restore session. Please try again.");
    }).finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const auth = await adapter();
      await auth.signInFromIOS(email, password);
      setSignedIn(true);
    } catch {
      setError("Unable to sign in. Check your credentials and connection.");
    } finally {
      setPassword("");
      setBusy(false);
    }
  }
  async function signOut() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const confirmed = await (await adapter()).logoutFromIOS();
      setSignedIn(false);
      if (!confirmed) setError("Signed out on this device; server logout could not be confirmed.");
    } catch {
      setError("Sign-out could not be fully confirmed. Please retry.");
    } finally { setBusy(false); }
  }
  return <main className="modal-backdrop">
    <section className="modal auth-modal">
      <p className="modal-eyebrow">iOS development preview</p>
      <h2 className="modal-title">Share &amp; Learn</h2>
      {!ready ? <p>Checking your session…</p> : signedIn ? <>
        <p className="form-notice">Signed in to the preview. Sharing and account features are not enabled in this test build.</p>
        <button className="btn btn-primary" disabled={busy} onClick={() => void signOut()}>Sign out</button>
      </> : <form className="auth-form" onSubmit={submit}>
        <p>Log in with an existing email and password. Email links and new accounts are not supported in this checkpoint.</p>
        <label className="field"><span>Email address</span><input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>
        <label className="field"><span>Password</span><input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></label>
        <p className="auth-hint">This test app keeps your session in the device Keychain until you sign out.</p>
        <button className="btn btn-primary" disabled={busy} type="submit">{busy ? "One moment…" : "Log in"}</button>
      </form>}
      {error && <p role="alert" className="form-error">{error}</p>}
    </section>
  </main>;
}
