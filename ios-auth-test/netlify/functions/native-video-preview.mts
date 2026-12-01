import { getUser } from "@netlify/identity";
import { getDeployStore } from "@netlify/blobs";
import { createHash } from "node:crypto";
import type { Config, Context } from "@netlify/functions";
const chunk = 4*1024*1024, limit = 50*1024*1024;
const headers = {"Cache-Control":"no-store",Vary:"Authorization, Cookie"};
const reply = (body: unknown,status=200)=>Response.json(body,{status,headers});
const hash = (data: Uint8Array|string)=>createHash("sha256").update(data).digest("hex");
export default async (req: Request, context: Context) => {
  if(context.site.id !== "b7911757-f272-4744-b704-1294f04e7a63") return reply({},404);
  if(!/^Bearer [^\s]+$/.test(req.headers.get("authorization")??"")) return reply({},401);
  const user = await getUser();
  if(!user?.id) return reply({},401);
  const {id,action}=context.params;
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)||new URL(req.url).search) return reply({},400);
  const store=getDeployStore({name:"native-private-video-preview",consistency:"strong"});
  const prefix=hash(user.id)+"/"+id.toLowerCase()+"/";
  if(req.method==="PUT" && /^(0|[1-9]|1[0-2])$/.test(action)){
    if(req.headers.get("content-type")!=="application/octet-stream") return reply({},415);
    const bytes=await req.arrayBuffer();
    if(!bytes.byteLength||bytes.byteLength>chunk) return reply({},413);
    const key=prefix+"part-"+action;
    const result=await store.set(key,bytes,{onlyIfNew:true});
    if(!result.modified){
      const old=await store.get(key,{type:"arrayBuffer"});
      if(!old||hash(new Uint8Array(old))!==hash(new Uint8Array(bytes))) return reply({},409);
    }
    return reply({index:Number(action),bytes:bytes.byteLength});
  }
  if(req.method!=="POST"||action!=="complete") return reply({},400);
  const raw=await req.text();
  if(raw.length>12000) return reply({},413);
  let d; try{d=JSON.parse(raw)}catch{return reply({},400)}
  if(!d||typeof d!=="object") return reply({},400);
  const allowed=(d.circle==="test-music"&&d.category==="music-songs"&&["","music-lessons"].includes(d.folder))||
    (d.circle==="test-learning"&&d.category==="learning-clips"&&["","learning-practice"].includes(d.folder));
  if(!allowed) return reply({},403);
  if(typeof d.title!=="string"||!d.title.trim()||d.title.length>200||typeof d.note!=="string"||d.note.length>2000||
    !Number.isInteger(d.size)||d.size<1||d.size>limit||typeof d.sha256!=="string"||!/^[a-f0-9]{64}$/.test(d.sha256)) return reply({},400);
  const metadata={circle:d.circle,category:d.category,folder:d.folder,title:d.title,note:d.note,size:d.size,sha256:d.sha256};
  const finalKey=prefix+"video";
  const existing=await store.getMetadata(finalKey);
  if(existing){
    if(existing.metadata?.signature!==hash(JSON.stringify(metadata))) return reply({},409);
    await Promise.all(Array.from({length:13},(_,i)=>store.delete(prefix+"part-"+i)));
    return reply({stored:true,sha256:d.sha256});
  }
  const parts: Uint8Array[]=[];
  for(let i=0;i<Math.ceil(d.size/chunk);i++){
    const part=await store.get(prefix+"part-"+i,{type:"arrayBuffer"});
    if(!part||part.byteLength!==Math.min(chunk,d.size-i*chunk)) return reply({},409);
    parts.push(new Uint8Array(part));
  }
  const video=Buffer.concat(parts);
  if(hash(video)!==d.sha256||video.length<12||video.toString("ascii",4,8)!=="ftyp") return reply({},400);
  const signature=hash(JSON.stringify(metadata));
  const result=await store.set(finalKey,new Blob([video]),{onlyIfNew:true,metadata:{signature}});
  if(!result.modified && (await store.getMetadata(finalKey))?.metadata?.signature!==signature) return reply({},409);
  await Promise.all(parts.map((_,i)=>store.delete(prefix+"part-"+i)));
  return reply({stored:true,sha256:d.sha256});
};
export const config: Config={path:"/api/native-video-preview/:id/:action",method:["PUT","POST"],rateLimit:{action:"rate_limit",aggregateBy:"ip",windowSize:60,windowLimit:60}};
