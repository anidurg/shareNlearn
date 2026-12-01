// TEMPORARY preview-only diagnostic; remove before merging this branch.
// No token, email, user ID, or other credential is returned or logged.
import type { Config, Context } from "@netlify/functions";
import { getUser } from "@netlify/identity";

export default async (_req: Request, context: Context) => {
  const headers = { "Cache-Control": "no-store", Vary: "Authorization, Cookie" };
  if (context.deploy?.context !== "deploy-preview") {
    return new Response(null, { status: 404, headers });
  }
  const user = await getUser();
  return Response.json({ authenticated: Boolean(user) }, {
    status: 200,
    headers,
  });
};

export const config: Config = {
  path: "/api/native-auth-probe",
  method: ["GET"],
};
