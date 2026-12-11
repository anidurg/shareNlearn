// Native transport foundation. Bundled separately for Capacitor.
// Use an explicit isolated test origin until the complete native auth flow is tested.
type NativeHttp = {
  request(options: {
    url: string;
    method: string;
    headers: Record<string, string>;
    data?: unknown;
    dataType?: "file";
    responseType: "text";
    disableRedirects: boolean;
  }): Promise<{ status: number; data: unknown; headers: Record<string, string> }>;
};

export function nativeApiUrl(origin: string, path: string): string {
  const base = new URL(origin);
  if (base.origin !== origin ||
      origin !== "https://share-n-learn-ios-test.netlify.app") {
    throw new Error("Native API requires an isolated Share & Learn test origin.");
  }
  if (!/^\/api\/[\w/-]+(?:\?[^#\\\s]*)?$/.test(path) || path.includes("//")) {
    throw new Error("Native API requires a relative API path.");
  }
  const url = new URL(path, base);
  if (url.origin !== base.origin || !url.pathname.startsWith("/api/")) {
    throw new Error("Native API destination refused.");
  }
  return url.href;
}

// The caller supplies a short-lived access token, never a refresh token.
// Native HTTP avoids relying on cross-origin browser cookies or global fetch patches.
export async function nativeApiRequest(
  http: NativeHttp, origin: string, path: string, accessToken: string,
  init: RequestInit = {},
): Promise<Response> {
  const url = nativeApiUrl(origin, path);
  const method = (init.method ?? "GET").toUpperCase();
  if (!["GET", "PUT", "POST", "PATCH", "DELETE"].includes(method) ||
      (method === "GET" && init.body != null)) throw new Error("Invalid API method.");
  let data: string | undefined;
  const binary = init.body instanceof Blob;
  if (init.body instanceof Blob) {
    const bytes = new Uint8Array(await init.body.arrayBuffer());
    const parts: string[] = [];
    for (let i = 0; i < bytes.length; i += 16384) {
      parts.push(String.fromCharCode(...bytes.subarray(i, i + 16384)));
    }
    data = btoa(parts.join(""));
  } else if (typeof init.body === "string") data = init.body;
  else if (init.body != null) throw new Error("Unsupported API body.");
  if (!accessToken || /\s/.test(accessToken)) throw new Error("Native access token required.");
  const headers = new Headers(init.headers);
  for (const name of headers.keys()) {
    if (!["accept", "content-type", "x-file-name"].includes(name)) throw new Error("Native API header refused.");
  }
  headers.set("Authorization", "Bearer " + accessToken);
  const result = await http.request({
    url, method, data, ...(binary ? { dataType: "file" as const } : {}), headers: Object.fromEntries([...headers].map(([k,v]) => [k === "content-type" ? "Content-Type" : k, v])),
    responseType: "text", disableRedirects: true,
  });
  if (result.status >= 300 && result.status < 400) throw new Error("Native API redirect refused.");
  const body = result.status === 204 || result.status === 205 ? null :
    typeof result.data === "string" ? result.data : JSON.stringify(result.data);
  return new Response(body, { status: result.status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
