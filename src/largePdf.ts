// The host caps streamed responses at 20 MB. Both private and shared PDF
// endpoints authorize each range independently and return at most 4 MB.
export async function largePdfBlob(url: string, signal: AbortSignal): Promise<Blob> {
  const parts: ArrayBuffer[] = [];
  let offset = 0;
  let total = 0;
  do {
    const response = await fetch(url, { signal, headers: { Range: `bytes=${offset}-` } });
    const range = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(response.headers.get("Content-Range") ?? "");
    if (response.status !== 206 || !range || Number(range[1]) !== offset ||
        (offset && total !== Number(range[3]))) throw new Error("Invalid PDF range");
    total = Number(range[3]);
    const part = await response.arrayBuffer();
    offset += part.byteLength;
    if (!part.byteLength || offset !== Number(range[2]) + 1 || offset > total) {
      throw new Error("Incomplete PDF range");
    }
    parts.push(part);
  } while (offset < total);
  return new Blob(parts, { type: "application/pdf" });
}
