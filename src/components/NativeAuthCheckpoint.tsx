import { useEffect, useState, type FormEvent } from "react";

type UploadDetails = {id:string;circle:string;category:string;folder:string;title:string;note:string};
// Private native WebView storage, scoped to the current login lifecycle.
const detailsPrefix = "native-upload-details-v1:";
function readSubmitted(id: string): UploadDetails | undefined {
  if (!isNativeIOS()) return;
  try {
    const value = JSON.parse(localStorage.getItem(detailsPrefix + id) ?? "null");
    if (value?.id === id && ["circle","category","folder","title","note"].every(key => typeof value[key] === "string")) return value;
  } catch { /* Invalid or unavailable local storage. */ }
}
function rememberSubmitted(details: UploadDetails) {
  if (!isNativeIOS()) return;
  localStorage.setItem(detailsPrefix + details.id, JSON.stringify(details));
}
function clearSubmitted() {
  if (!isNativeIOS()) return;
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const key = localStorage.key(i);
    if (key?.startsWith(detailsPrefix)) localStorage.removeItem(key);
  }
}
type NativeAuth = {
  uploadPreviewVideo(details: UploadDetails): Promise<{stored:boolean;alreadyStored?:boolean}>;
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

type PendingVideo = { id: string; size: number; format?: "mp3" | "mp4" | "m4a" | "pdf" };

type TestCircle = { id: string; name: string };
type Destination = { categories: TestCircle[]; folders: TestCircle[] };
const validChoices = (rows: unknown): rows is TestCircle[] => Array.isArray(rows) && rows.every(row => row && typeof row.id === "string" && row.id.length > 0 && typeof row.name === "string") && new Set(rows.map(row => row.id)).size === rows.length;

async function loadTestCircles(): Promise<Response> {
  return (await adapter()).authenticatedIOSRequest("/api/native-test-circles");
}

export function NativeVideoDetails({ video, onCancel, loadCircles = loadTestCircles, upload, submitted, onSubmitted }: {
  submitted?: UploadDetails; onSubmitted?: (details: UploadDetails) => void;
  video: PendingVideo; onCancel: () => void; loadCircles?: () => Promise<Response>; upload?: (details: UploadDetails) => Promise<{stored:boolean;alreadyStored?:boolean}>;
}) {
  const [previewCircles, setPreviewCircles] = useState<TestCircle[]>([]);
  const [circleStatus, setCircleStatus] = useState("Loading test circles…");
  const [circle, setCircle] = useState(submitted?.circle ?? "");
  const [destinations, setDestinations] = useState<Record<string, Destination>>({});
  const [category, setCategory] = useState(submitted?.category ?? "");
  const [folder, setFolder] = useState(submitted?.folder ?? "");
  useEffect(() => {
    let active = true;
    let generation = 0;
    async function refresh() {
      const current = ++generation;
      setPreviewCircles([]);
      setDestinations({});
      setCircleStatus("Loading test circles…");
      try {
        const response = await loadCircles();
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!validChoices(data.circles) || !data.options || !data.circles.every((row: TestCircle) =>
          Object.prototype.hasOwnProperty.call(data.options, row.id) &&
          validChoices(data.options[row.id]?.categories) && validChoices(data.options[row.id]?.folders))) throw new Error();
        if (!active || current !== generation) return;
        const rows: TestCircle[] = data.circles;
        setPreviewCircles(rows);
        setDestinations(data.options);
        setCircle(id => rows.some(row => row.id === id) ? id : "");
        setCircleStatus(rows.length ? "" : "No eligible test circles.");
      } catch {
        if (!active || current !== generation) return;
        setCircle("");
        setCategory("");
        setFolder("");
        setCircleStatus("Unable to load test circles.");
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
  }, [loadCircles]);
  const [title, setTitle] = useState(submitted?.title ?? "");
  const [note, setNote] = useState(submitted?.note ?? "");
  const destination = previewCircles.some(row => row.id === circle) ? destinations[circle] : undefined;
  const categoryValid = destination?.categories.some(row => row.id === category) ?? false;
  const folderValid = folder === "" || (destination?.folders.some(row => row.id === folder) ?? false);
  useEffect(() => {
    if (circleStatus === "Loading test circles…") return;
    if (!categoryValid) setCategory("");
    if (!folderValid) setFolder("");
  }, [categoryValid, folderValid, circleStatus]);
  const [uploading, setUploading] = useState(false);
  const [uploaded, setUploaded] = useState(false);
  const [alreadyStored, setAlreadyStored] = useState(false);
  const [uploadError, setUploadError] = useState("");
  async function share() {
    if (!upload || !complete || uploading || uploaded) return;
    setUploading(true); setUploadError("");
    try {
      const details = {id:video.id,circle,category,folder,title:title.trim(),note};
      // Preserve the first attempted details until a successful acknowledgement.
      if (!submitted) onSubmitted?.(details);
      const result = await upload(details);
      if (!result.stored) throw new Error();
      onSubmitted?.(details);
      setAlreadyStored(result.alreadyStored === true);
      setUploaded(true);
    } catch (error) {
      const code = (error as {code?: string} | null)?.code;
      setUploadError(code === "ALREADY_STORED_CONFLICT" ? "This recording is already stored with different details. Nothing was overwritten. Your local copy is retained." : code === "STORED_METADATA_UNAVAILABLE" ? "The existing upload could not be verified. Nothing was overwritten. Your local copy is retained." : "Upload could not be confirmed. Your file is retained. Retry with the same details.");
    }
    finally { setUploading(false); }
  }
  const complete = !!destination && categoryValid && folderValid && title.trim().length > 0;
  return <section aria-label="Video details">
    <h3>Keep this in a circle</h3>
    <p>{(video.size / (1024 * 1024)).toFixed(2)} MB · {(video.format ?? "mp4").toUpperCase()}</p>
    <p className="field-hint">Development preview: server-filtered synthetic memberships only.</p>
    <fieldset disabled={uploading || uploaded}>
    <label className="field"><span>Circle</span>
      <select disabled={!previewCircles.length} value={previewCircles.some(row => row.id === circle) ? circle : ""} onChange={e => { setCircle(e.target.value); setCategory(""); setFolder(""); }}>
        <option value="">Select a test circle</option>
        {previewCircles.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
      </select>
    </label>
    {circleStatus && <p role="status">{circleStatus}</p>}
    <label className="field"><span>Category</span>
      <select disabled={!destination?.categories.length} value={categoryValid ? category : ""} onChange={e => setCategory(e.target.value)}>
        <option value="">Select a category</option>
        {destination?.categories.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
      </select>
    </label>
    {destination && !destination.categories.length && <p>No categories available.</p>}
    <label className="field"><span>Folder (optional)</span>
      <select disabled={!destination} value={folderValid ? folder : ""} onChange={e => setFolder(e.target.value)}>
        <option value="">Top of circle</option>
        {destination?.folders.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
      </select>
    </label>
    <label className="field"><span>Title</span>
      <input value={title} onChange={e => setTitle(e.target.value)} placeholder="What is it?" maxLength={200} />
    </label>
    <label className="field"><span>Anything else (optional)</span>
      <textarea value={note} onChange={e => setNote(e.target.value)} rows={4} maxLength={2000} />
    </label>
    </fieldset>
    <p role="status">{uploaded ? (alreadyStored ? "Recording already stored. No duplicate created. Local copy retained." : video.format === "pdf" ? "PDF stored privately in the test environment. Local copy retained." : (video.format === "mp3" || video.format === "m4a") ? "Audio stored privately in the test environment. Local copy retained." : "Video stored privately in the test environment. Local copy retained.") : uploading ? "Uploading test recording…" : complete ? (upload ? "Details ready. Upload to private test storage." : "Details ready. Upload is not enabled yet.") : "Choose a test circle, category and enter a title."}</p>
    {uploadError && <p role="alert">{uploadError}</p>}
    <button type="button" className="btn btn-primary" disabled={!upload || !complete || uploading || uploaded} onClick={() => void share()}>{video.format === "pdf" ? "Share PDF" : (video.format === "mp3" || video.format === "m4a") ? "Share audio" : "Share video"}</button>
    <button type="button" className="btn" disabled={uploading} onClick={onCancel}>Cancel details</button>
    <p className="field-hint">Submitted details are saved on this device until you sign out. Your local file is retained.</p>
  </section>;
}

function NativeVideoInbox() {
  const [submittedDetails, setSubmittedDetails] = useState<Record<string, UploadDetails>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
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
  const [videos, setVideos] = useState<PendingVideo[]>([]);
  const [status, setStatus] = useState("Checking incoming recordings…");
  useEffect(() => {
    let active = true;
    let generation = 0;
    async function refresh() {
      const current = ++generation;
      try {
        if (!isNativeIOS()) throw new Error();
        const bridge = (window as Window & { Capacitor?: {
          Plugins?: { NativeSession?: { listPendingVideos(): Promise<{ videos: PendingVideo[] }> } }
        } }).Capacitor;
        const result = await bridge?.Plugins?.NativeSession?.listPendingVideos();
        if (!result || !Array.isArray(result.videos)) throw new Error();
        if (active && current === generation) {
          setVideos(result.videos);
          setSelectedId(id => result.videos.some(video => video.id === id) ? id : null);
          setStatus(result.videos.length ? "" : "No incoming recordings.");
        }
      } catch {
        if (active && current === generation) {
          setVideos([]);
          setSelectedId(null);
          setStatus("Incoming recordings are unavailable.");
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
  const selected = videos.find(video => video.id === selectedId);
  return <section aria-label="Incoming videos">
    <h3>Incoming recordings</h3>
    {status && <p>{status}</p>}
    {videos.length > 0 && <ul>{videos.map((video, index) =>
      <li key={video.id}>{video.format === "pdf" ? "PDF document" : video.format === "m4a" ? "Audio (M4A)" : video.format === "mp3" ? "Audio (MP3)" : "Video"} {index + 1} — {(video.size / (1024 * 1024)).toFixed(2)} MB <button type="button" className="btn" disabled={previewing} onClick={() => void preview(video.id)}>Preview</button> <button type="button" className="btn" disabled={previewing} onClick={() => setSelectedId(video.id)}>Add details</button></li>
    )}</ul>}
    {selected && <NativeVideoDetails key={selected.id} video={selected} submitted={submittedDetails[selected.id] ?? readSubmitted(selected.id)} onSubmitted={details => { rememberSubmitted(details); setSubmittedDetails(old => ({...old,[details.id]:details})); }} onCancel={() => setSelectedId(null)} upload={async details => (await adapter()).uploadPreviewVideo(details)} />}
    {previewError && <p className="form-error">{previewError}</p>}
    <p>Use non-sensitive test recordings only. Uploads go to private test storage; local copies are retained.</p>
  </section>;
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
      if (active) { if (!value) clearSubmitted(); setSignedIn(value); }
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
      clearSubmitted();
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
      clearSubmitted();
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
      <div className="modal-body" style={{ minHeight: 0 }}>
      {!ready ? <p>Checking your session…</p> : signedIn ? <>
        <p className="form-notice">Signed in to the preview.</p>
        <NativeVideoInbox />
        <button className="btn btn-primary" disabled={busy} onClick={() => void signOut()}>Sign out</button>
      </> : <form className="auth-form" onSubmit={submit}>
        <p>Log in with an existing email and password. Email links and new accounts are not supported in this checkpoint.</p>
        <label className="field"><span>Email address</span><input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>
        <label className="field"><span>Password</span><input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></label>
        <p className="auth-hint">This test app keeps your session in the device Keychain until you sign out.</p>
        <button className="btn btn-primary" disabled={busy} type="submit">{busy ? "One moment…" : "Log in"}</button>
      </form>}
      {error && <p role="alert" className="form-error">{error}</p>}
      </div>
    </section>
  </main>;
}
