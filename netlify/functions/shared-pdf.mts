import type { Config, Context } from "@netlify/functions";
import { admittedUser } from "../lib/access.js";
import { myCircleIds } from "../lib/circles.js";
import { shareByToken, shareTokenFrom, sharedItem } from "../lib/item-shares.js";
import { attachmentDisposition, attachmentStore, isAttachmentKey, parseAttachments } from "../lib/attachments.js";
import type { FieldValueResponse } from "../lib/fields.js";
import { bytesResponse, servedByteCount } from "../lib/ranges.js";
import { recordServed, uploaderOf } from "../lib/usage.js";

const headers = {
  "Cache-Control": "private, no-store",
  "Netlify-CDN-Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};
const missing = () => new Response("Not found", { status: 404, headers });

export default async (req: Request, context: Context) => {
  const token = shareTokenFrom(context.params);
  const key = context.params.key;
  if (!token || !isAttachmentKey(key) || !key) return missing();
  const share = await shareByToken(token);
  if (!share) return missing();

  // Re-evaluate the same visibility policy as the landing page on every read,
  // including range requests. Only current, visible file answers can grant access.
  const view = await sharedItem(share, await myCircleIds(await admittedUser()));
  if (!view?.item || view.locked) return missing();
  const values = view.item.fieldValues as FieldValueResponse[] | undefined;
  if (!values?.some(row => row.kind === "file" && row.uploadKind === "document" &&
    parseAttachments(row.value).some(file => file.key === key && /\.pdf$/i.test(file.name.trim()))
  )) return missing();

  const result = await attachmentStore().getWithMetadata(key, { type: "arrayBuffer" });
  if (!result || result.metadata?.contentType !== "application/pdf") return missing();
  const bytes = new Uint8Array(result.data as ArrayBuffer);
  const range = req.headers.get("range");
  await recordServed(uploaderOf(key), servedByteCount(bytes, range));
  return bytesResponse(bytes, "application/pdf", range, {
    ...headers,
    "Content-Disposition": attachmentDisposition(result.metadata.name, true),
  });
};

export const config: Config = { path: "/api/shared/:token/pdf/:key", method: ["GET"] };
