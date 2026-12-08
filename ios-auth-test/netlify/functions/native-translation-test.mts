import { getUser } from "@netlify/identity";
import { getStore } from "@netlify/blobs";
import type { Config, Context } from "@netlify/functions";

// Build 13: deliberately limited, one-shot development benchmark.
const reply = (body: unknown, status = 200) => Response.json(body, {status, headers: {"Cache-Control":"no-store", Vary:"Authorization, Cookie"}});
// Reserve before any future paid request. Never release automatically on timeout.
async function reserveAttempt(store: ReturnType<typeof getStore>) {
  const result = await store.set("suvani-benchmark-v1-attempt", JSON.stringify({reservedAt:new Date().toISOString()}), {onlyIfNew:true});
  return result.modified;
}
export default async (req: Request, context: Context) => {
  if (context.site.id !== "b7911757-f272-4744-b704-1294f04e7a63") return reply({},404);
  if (!/^Bearer [^\s]+$/.test(req.headers.get("authorization") ?? "")) return reply({},401);
  const user = await getUser();
  const owner = process.env.TRANSLATION_TEST_OWNER_ID;
  if (!owner || !user?.id || user.id !== owner) return reply({},403);
  if (req.method !== "POST" || new URL(req.url).search) return reply({},400);
  const key = process.env.OPENAI_API_KEY;
  const model = process.env.TRANSLATION_TEST_MODEL;
  if (!key || !model || process.env.TRANSLATION_TEST_ENABLED !== "true") return reply({code:"test_disabled"},503);
  // Activation requires a separate cost review; no provider request in this scaffold.
  const store = getStore({name:"native-translation-test",consistency:"strong"});
  const existing = await store.get("suvani-benchmark-v1",{type:"json"});
  const reservation = await store.get("suvani-benchmark-v1-attempt",{type:"json"});
  return reply({ready:true,benchmark:"suvani-v1",existing:!!existing,attemptReserved:!!reservation,liveRequestsEnabled:false});
};
export const config: Config = {path:"/api/native-translation-test",method:["POST"],rateLimit:{action:"rate_limit",aggregateBy:"ip",windowSize:60,windowLimit:5}};
