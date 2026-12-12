import type { IncomingFile } from "./incoming-share";

export type PendingImport = { id: string; size: number; format: "mp3" | "mp4" | "m4a" | "pdf" };
export type InboxBridge = {
  listPendingVideos(): Promise<{videos: PendingImport[]}>;
  readImport(input: {id: string; offset: number}): Promise<{chunk: string}>;
  previewPendingVideo(input: {id: string}): Promise<void>;
  removeImport(input: {id: string}): Promise<void>;
};

// Listing a file must never read its bytes or send it to a server.
export function localImport(video: PendingImport, bridge: InboxBridge): IncomingFile {
  const { id, format, size } = video;
  const type = {mp3:"audio/mpeg", mp4:"video/mp4", m4a:"audio/mp4", pdf:"application/pdf"}[format];
  const name = "WhatsApp-" + id.slice(0, 8) + "." + format;
  return {
    url: "inbox:" + id, name, type, file: {name, type, size},
    preview: () => bridge.previewPendingVideo({id}),
    async loadFile() {
      const chunks: Blob[] = [];
      for (let offset = 0; offset < size;) {
        const {chunk} = await bridge.readImport({id, offset});
        const bytes = Uint8Array.from(atob(chunk), c => c.charCodeAt(0));
        if (!bytes.length || offset + bytes.length > size) throw Error("Incomplete file. Try again.");
        chunks.push(new Blob([bytes]));
        offset += bytes.length;
      }
      return new File(chunks, name, {type});
    },
  };
}

// Ignore overlapping foreground notifications, stale reads and files already
// presented this session. A manual inbox tap always bypasses this filter.
export function watchImports(
  events: EventTarget, visibility: Document, list: () => Promise<PendingImport[]>,
  seen: Set<string>, show: (fresh: PendingImport[]) => void, failed: () => void,
) {
  let generation = 0;
  const refresh = async () => {
    const current = ++generation;
    if (visibility.visibilityState === "hidden") return;
    try {
      const videos = await list();
      if (generation !== current) return;
      const fresh = videos.filter(video => !seen.has(video.id));
      seen.clear();
      videos.forEach(video => seen.add(video.id));
      if (fresh.length) show(fresh);
    } catch {
      if (generation === current) failed();
    }
  };
  visibility.addEventListener("visibilitychange", refresh);
  events.addEventListener("ios-active", refresh);
  events.addEventListener("focus", refresh);
  void refresh();
  return () => {
    generation++;
    visibility.removeEventListener("visibilitychange", refresh);
    events.removeEventListener("ios-active", refresh);
    events.removeEventListener("focus", refresh);
  };
}
