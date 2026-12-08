import { getUser } from "@netlify/identity";
import { getStore } from "@netlify/blobs";
import type { Config, Context } from "@netlify/functions";

// Build 13: deliberately limited, one-shot development benchmark.
const reply = (body: unknown, status = 200) => Response.json(body, {status, headers: {"Cache-Control":"no-store", Vary:"Authorization, Cookie"}});
// Reserve before any future paid request. Never release automatically on timeout.
async function reserveAttempt(store: ReturnType<typeof getStore>) {
  const result = await store.set("spiritual-passage-v1-attempt", JSON.stringify({reservedAt:new Date().toISOString(),reason:"manual authorization for replacement v3 key passage benchmark"}), {onlyIfNew:true});
  return result.modified;
}
export default async (req: Request, context: Context) => {
  if (context.site.id !== "b7911757-f272-4744-b704-1294f04e7a63") return reply({},404);
  // Browser identity uses same-origin session cookies; reject cross-origin POSTs.
  if (req.headers.get("origin") !== "https://share-n-learn-ios-test.netlify.app" || req.headers.get("x-translation-test") !== "suvani-v1") return reply({},403);
  const user = await getUser();
  const owner = process.env.TRANSLATION_TEST_OWNER_ID;
  if (!owner || !user?.id || user.id !== owner) return reply({},403);
  if (req.method !== "POST" || new URL(req.url).search) return reply({},400);
  const key = process.env.OPENAI_API_KEY?.trim();
  const model = "gpt-6.1-terra";
  if (!key || process.env.TRANSLATION_TEST_ENABLED !== "true") return reply({code:"test_disabled"},503);
  // Fixed short benchmark; no caller-controlled prompt or model.
  const store = getStore({name:"native-translation-test",consistency:"strong"});
  const existing = await store.get("spiritual-passage-v1",{type:"json"});
  if (existing) return reply({cached:true,result:existing});
  if (!key.startsWith("sk-") || /\s/.test(key)) return reply({code:"invalid_key_format"},503);
  if (!(await reserveAttempt(store))) return reply({code:"attempt_already_reserved"},409);
  // Short Kannada terminology benchmark, not a verified transcription of the magazine.
  const source = "ನಿಷ್ಕಾಮಕರ್ಮದ ಮೂಲಕ ಮನಸ್ಸಿನ ಶುದ್ಧಿಯನ್ನು ಸಾಧಿಸಬೇಕು. ಭಗವಂತನ ಅನುಗ್ರಹದಿಂದ ಭಕ್ತಿ ಮತ್ತು ಜ್ಞಾನ ವೃದ್ಧಿಯಾಗುತ್ತವೆ.";
  try {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method:"POST", redirect:"error", signal:AbortSignal.timeout(20000),
      headers:{"Authorization":"Bearer "+key,"Content-Type":"application/json"},
      body:JSON.stringify({model,store:false,service_tier:"default",reasoning:{effort:"low"},max_output_tokens:2048,
        instructions:"Translate this Kannada spiritual passage into faithful, readable English in the Dvaita tradition. Preserve important spiritual terms with contextual meanings. Do not add doctrine or omit sentences.",
        input:source})
    });
    if (!response.ok) {
      const error = await response.json().catch(()=>null);
      const known = ["invalid_api_key","incorrect_api_key","insufficient_permissions","missing_scope","insufficient_quota","model_not_found","invalid_request_error","rate_limit_exceeded","invalid_value","unsupported_parameter","invalid_api_key_format","account_deactivated"];
      const providerCode = known.includes(error?.error?.code) ? error.error.code : known.includes(error?.error?.type) ? error.error.type : "unclassified";
      return reply({code:"provider_request_failed_"+providerCode,providerStatus:response.status},502);
    }
    const data = await response.json();
    const usage = data.usage;
    const text = (Array.isArray(data.output)?data.output:[]).filter((item:any)=>item.type==="message").flatMap((item:any)=>Array.isArray(item.content)?item.content:[]).filter((part:any)=>part.type==="output_text"&&typeof part.text==="string").map((part:any)=>part.text).join("\n");
    if (data.status!=="completed" || !text.trim() || !Number.isInteger(usage?.input_tokens) || !Number.isInteger(usage?.output_tokens)) return reply({code:"incomplete_translation"},502);
    const result = {source,translation:text,model,usage,estimatedCostUSD:(usage.input_tokens+5*usage.output_tokens)/1000000,status:"unreviewed",createdAt:new Date().toISOString()};
    await store.set("spiritual-passage-v1",JSON.stringify(result),{onlyIfNew:true});
    return reply({cached:false,result});
  } catch { return reply({code:"attempt_failed_no_retry"},502); }
};
export const config: Config = {path:"/api/native-translation-test",method:["POST"],rateLimit:{action:"rate_limit",aggregateBy:"ip",windowSize:60,windowLimit:5}};
