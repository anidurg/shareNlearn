import { createHash } from "node:crypto";

// Scope retries to one uploader and immutable metadata. Including the name
// prevents one form from changing the download name on an earlier share.
export function attachmentId(member: string, name: string, type: string, data: Uint8Array | ArrayBuffer) {
  return createHash("sha256")
    .update(JSON.stringify([member, name, type]))
    .update(data instanceof Uint8Array ? data : new Uint8Array(data))
    .digest("hex");
}
