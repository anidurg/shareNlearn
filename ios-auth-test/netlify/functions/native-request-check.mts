import type { Config, Context } from "@netlify/functions";

export default async (req: Request, context: Context) => {
  const headers = { "Cache-Control": "no-store" };
  if (context.site.id !== "b7911757-f272-4744-b704-1294f04e7a63") return new Response(null, { status: 404, headers });
  const jsonContentType = req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() === "application/json";
  const raw = await req.text();
  if (raw.length > 2048) return new Response(null, { status: 413, headers });
  let parsed: any = null;
  let validJson = false;
  try { parsed = JSON.parse(raw); validJson = true; } catch {}
  return Response.json({
    bodyPresent: raw.length > 0,
    jsonContentType,
    validJson,
    grantTypePassword: parsed?.grant_type === "password",
    usernameMatchesDummy: parsed?.username === "diagnostic@example.invalid",
    passwordMatchesDummy: parsed?.password === "dummy-not-a-secret"
  }, { headers });
};
export const config: Config = { path: "/api/native-request-check", method: ["POST"], rateLimit: { action: "rate_limit", aggregateBy: ["ip"], windowSize: 60, windowLimit: 20 } };
