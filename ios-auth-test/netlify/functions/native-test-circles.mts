import { getUser } from "@netlify/identity";
import type { Config, Context } from "@netlify/functions";

// Synthetic policy only. No production database or real member data.
export default async (_req: Request, context: Context) => {
  const headers = {"Cache-Control":"no-store", Vary:"Authorization, Cookie"};
  if (context.site.id !== "b7911757-f272-4744-b704-1294f04e7a63") return new Response(null,{status:404,headers});
  const user = await getUser();
  if (!user?.id) return Response.json({error:"Unauthorized"},{status:401,headers});
  // Every invited test identity receives the same synthetic membership scenario.
  const memberships = [
    {id:"test-music",name:"Music practice (test circle)",active:true,video:true},
    {id:"test-learning",name:"Learning together (test circle)",active:true,video:true},
    {id:"test-revoked",name:"Revoked test circle",active:false,video:true},
    {id:"test-text",name:"Text-only test circle",active:true,video:false},
    {id:"test-restricted",name:"Restricted test circle",active:false,video:true},
  ];
  const destinations = {
    "test-music": {categories:[{id:"music-songs",name:"Songs",video:true},{id:"music-notes",name:"Notes",video:false}],folders:[{id:"music-lessons",name:"Music lessons",visible:true},{id:"music-hidden",name:"Hidden",visible:false}]},
    "test-learning": {categories:[{id:"learning-clips",name:"Learning clips",video:true}],folders:[{id:"learning-practice",name:"Practice",visible:true}]},
  };
  const eligible = memberships.filter(row=>row.active && row.video);
  const options = Object.fromEntries(eligible.map(row=>{
    const destination = destinations[row.id as keyof typeof destinations];
    return [row.id,{
      categories:destination.categories.filter(c=>c.video).map(({id,name})=>({id,name})),
      folders:destination.folders.filter(f=>f.visible).map(({id,name})=>({id,name})),
    }];
  }));
  return Response.json({options,circles:memberships.filter(row=>row.active && row.video).map(({id,name})=>({id,name}))},{headers});
};
export const config: Config = {path:"/api/native-test-circles",method:["GET"]};
