import { getUser } from "@netlify/identity";
import type { Config, Context } from "@netlify/functions";
export default async (_req: Request, context: Context) => {
  const headers = {"Cache-Control":"no-store", Vary:"Authorization, Cookie"};
  if (context.site.id !== "b7911757-f272-4744-b704-1294f04e7a63") return new Response(null,{status:404,headers});
  const user = await getUser();
  return Response.json({authenticated: Boolean(user)}, {headers});
};
export const config: Config = {path:"/api/native-auth-probe",method:["GET"]};
