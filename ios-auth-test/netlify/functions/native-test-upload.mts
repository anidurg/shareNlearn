import { getUser } from "@netlify/identity";
import { getDeployStore } from "@netlify/blobs";
import type { Config, Context } from "@netlify/functions";
import { createHash } from "node:crypto";

// Transport-only fixture: two full chunks and a short final chunk.
// No personal media accepted, no production database, no public download.
const sizes = [4 * 1024 * 1024, 4 * 1024 * 1024, 17];
const headers = {"Cache-Control":"no-store", Vary:"Authorization, Cookie"};
const reply = (body: unknown, status = 200) => Response.json(body, {status, headers});
const digest = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const fixture = (index: number) => Buffer.alloc(sizes[index], 0x41 + index);

export default async (req: Request, context: Context) => {
  if (context.site.id !== "b7911757-f272-4744-b704-1294f04e7a63") return reply({error:"Not found"},404);
  const user = await getUser();
  if (!user?.id) return reply({error:"Unauthorized"},401);
  if (new URL(req.url).search) return reply({error:"Unexpected query"},400);
  const action = context.params.action;
  const owner = createHash("sha256").update(user.id).digest("hex");
  const key = (index: number) => owner + "/fixture/" + index;
  const store = getDeployStore({name:"native-upload-fixtures",consistency:"strong"});
  if (req.method === "PUT" && /^[012]$/.test(action)) {
    const index = Number(action);
    if (req.headers.get("content-type") !== "application/octet-stream") return reply({error:"Unsupported content type"},415);
    const length = req.headers.get("content-length");
    if (length !== null && (!/^\d+$/.test(length) || Number(length) !== sizes[index])) return reply({error:"Unexpected size"},400);
    const bytes = new Uint8Array(await req.arrayBuffer());
    if (bytes.byteLength > 4 * 1024 * 1024) return reply({error:"Part too large"},413);
    if (bytes.byteLength !== sizes[index] || digest(bytes) !== digest(fixture(index))) return reply({error:"Only the synthetic fixture is accepted"},400);
    await store.set(key(index), bytes.buffer as ArrayBuffer);
    return reply({index,bytes:bytes.byteLength});
  }
  if (req.method === "POST" && action === "complete") {
    if (req.body !== null && (await req.arrayBuffer()).byteLength !== 0) return reply({error:"Unexpected body"},400);
    const hash = createHash("sha256");
    let total = 0;
    for (let index = 0; index < sizes.length; index++) {
      const part = await store.get(key(index), {type:"arrayBuffer"});
      if (!part) return reply({error:"Missing part"},409);
      const bytes = new Uint8Array(part);
      if (bytes.byteLength !== sizes[index] || digest(bytes) !== digest(fixture(index))) return reply({error:"Invalid stored part"},409);
      total += bytes.byteLength;
      hash.update(bytes);
    }
    const sha256 = hash.digest("hex");
    await Promise.all(sizes.map((_,index)=>store.delete(key(index))));
    return reply({bytes:total,sha256,fixture:true});
  }
  return reply({error:"Unsupported operation"},400);
};
export const config: Config = {path:"/api/native-test-upload/:action",method:["PUT","POST"],rateLimit:{action:"rate_limit",aggregateBy:"ip",windowSize:60,windowLimit:30}};
