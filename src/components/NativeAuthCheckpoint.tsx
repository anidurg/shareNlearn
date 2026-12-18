import { localImport, type InboxBridge, type PendingImport } from "../ios-inbox";
import { type NativeAuth, adapter, isNativeIOS } from "../ios";
import type { IncomingFile } from "../incoming-share";
import { useEffect, useState, type FormEvent } from "react";

export function NativeVideoInbox({onSelect}: {onSelect(file: IncomingFile): void}) {
  const [previewing, setPreviewing] = useState(false);
  const [previewError, setPreviewError] = useState("");
  async function preview(id: string) {
    if (previewing) return;
    setPreviewing(true);
    setPreviewError("");
    try {
      if (!isNativeIOS()) throw new Error();
      const plugin = (window as Window & { Capacitor?: {
        Plugins?: { NativeSession?: { previewPendingVideo(options: { id: string }): Promise<void> } }
      } }).Capacitor?.Plugins?.NativeSession;
      if (!plugin) throw new Error();
      await plugin.previewPendingVideo({ id });
    } catch { setPreviewError("Unable to preview this recording."); }
    finally { setPreviewing(false); }
  }
  const [videos, setVideos] = useState<PendingImport[]>([]);
  const [status, setStatus] = useState("Checking shared files…");
  useEffect(() => {
    let active = true;
    let generation = 0;
    async function refresh() {
      const current = ++generation;
      try {
        if (!isNativeIOS()) throw new Error();
        const result = await inboxPlugin().listPendingVideos();
        if (!result || !Array.isArray(result.videos)) throw new Error();
        if (active && current === generation) {
          setVideos(result.videos);

          setStatus(result.videos.length ? "" : "No incoming files.");
        }
      } catch {
        if (active && current === generation) {
          setVideos([]);

          setStatus("Incoming files are unavailable.");
        }
      }
    }
    void refresh();
    const visible = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  return <section aria-label="Shared files">
    <h3>Incoming files</h3>
    {status && <p>{status}</p>}
    {videos.length > 0 && <ul>{videos.map((video, index) =>
      <li key={video.id}>{video.format === "pdf" ? "PDF document" : video.format === "m4a" ? "Audio (M4A)" : video.format === "mp3" ? "Audio (MP3)" : "Video"} {index + 1} — {(video.size / (1024 * 1024)).toFixed(2)} MB <button type="button" className="btn" disabled={previewing} onClick={() => void preview(video.id)}>Preview</button> <button type="button" className="btn" disabled={previewing} onClick={() => onSelect(localImport(video, inboxPlugin()))}>Add details</button></li>
    )}</ul>}
    {previewError && <p className="form-error">{previewError}</p>}
    <p>Choose a file to add details. Nothing uploads until you tap Upload file.</p>
  </section>;
}

export function inboxPlugin(): InboxBridge {
  if (!isNativeIOS()) throw new Error();
  return (window as unknown as {Capacitor:{Plugins:{NativeSession:InboxBridge}}}).Capacitor.Plugins.NativeSession;
}

export function removeSavedImport(file?: IncomingFile) {
  if (file?.url.startsWith("inbox:")) {
    void inboxPlugin().removeImport({id:file.url.slice(6)}).catch(() =>
      window.alert("Saved, but the file remains on this device. Do not share it again."));
  }
}

export function NativeAuthCheckpoint({children}: {children: React.ReactNode}) {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    const reset = () => { setSignedIn(false); };
    window.addEventListener("ios-logout", reset);
    return () => window.removeEventListener("ios-logout", reset);
  }, []);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    adapter().then(auth => auth.restoreIOSSession()).then(value => {
      if (active) { setSignedIn(value); }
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
  if (signedIn) return <>{children}</>;
  return <main className="modal-backdrop">
    <section className="modal auth-modal">
      <p className="modal-eyebrow">Member sign-in</p>
      <h2 className="modal-title">Share &amp; Learn</h2>
      <div className="modal-body" style={{ minHeight: 0 }}>
      {!ready ? <p>Checking your session…</p> : <form className="auth-form" onSubmit={submit}>
        <p>Sign in to Share &amp; Learn.</p>
        <label className="field"><span>Email address</span><input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>
        <label className="field"><span>Password</span><input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></label>
        <p className="auth-hint">Your session is stored in the iOS Keychain until you sign out.</p>
        <button className="btn btn-primary" disabled={busy} type="submit">{busy ? "Signing in…" : "Sign in"}</button>
      </form>}
      {error && <p role="alert" className="form-error">{error}</p>}
      </div>
    </section>
  </main>;
}
