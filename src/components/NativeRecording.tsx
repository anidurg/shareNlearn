import { useState } from "react";
import { adapter } from "../ios";

export function NativeRecording({ path }: { path: string }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function play() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await (await adapter()).playRecording(path);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return <>
    <button type="button" className="chip-button chip-strong" disabled={busy} onClick={() => void play()}>
      {busy ? "Opening recording…" : failed ? "Retry playback" : "▶ Play recording"}
    </button>
    {failed && <span role="alert">Could not open the recording. Check your connection and access to this post.</span>}
  </>;
}
