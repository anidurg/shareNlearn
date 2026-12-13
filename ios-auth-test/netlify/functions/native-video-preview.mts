import { getUser } from "@netlify/identity";
import { getDeployStore } from "@netlify/blobs";
import { createHash } from "node:crypto";
import type { Config, Context } from "@netlify/functions";
const chunk = 4*1024*1024, limit = 50*1024*1024;
const headers = {"Cache-Control":"no-store",Vary:"Authorization, Cookie"};
const reply = (body: unknown,status=200)=>Response.json(body,{status,headers});
const hash = (data: Uint8Array|string)=>createHash("sha256").update(data).digest("hex");
// Validate contiguous MPEG Layer III frames; allow ID3v2 and ID3v1 tags.
function isMP3(b: Buffer): boolean {
  let p=0, end=b.length, frames=0;
  if(b.subarray(0,3).toString("ascii")==="ID3"){
    if(end<10 || ![2,3,4].includes(b[3]) || b.subarray(6,10).some(x=>x>127)) return false;
    p=10+b[6]*2097152+b[7]*16384+b[8]*128+b[9]+(b[3]===4&&(b[5]&16)?10:0);
  }
  if(end>=128 && b.subarray(end-128,end-125).toString("ascii")==="TAG") end-=128;
  while(p+4<=end){
    const a=b[p+1], v=(a>>3)&3, layer=(a>>1)&3, rate=b[p+2]>>4, sr=(b[p+2]>>2)&3;
    if(b[p]!==255||(a&224)!==224||v===1||layer!==1||rate===0||rate===15||sr===3) return false;
    const kb=(v===3?[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320]:[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160])[rate];
    const hz=[44100,48000,32000][sr]/(v===3?1:v===2?2:4);
    const n=Math.floor((v===3?144000:72000)*kb/hz)+((b[p+2]>>1)&1);
    if(n<4||p+n>end) return false;
    p+=n; frames++;
  }
  return frames>=2 && p===end;
}
// Structural ISO BMFF validation: require an audio track, no video track, and media data.
function isM4A(b: Buffer): boolean {
  function boxes(start:number,end:number) {
    const out:{type:string,start:number,end:number}[]=[];
    for(let p=start;p<end;){
      if(end-p<8 || out.length>=100000) throw new Error("invalid box");
      let n=b.readUInt32BE(p), h=8;
      if(n===1){if(end-p<16) throw new Error("invalid size"); const big=b.readBigUInt64BE(p+8); if(big>BigInt(end-p)) throw new Error("invalid size"); n=Number(big);h=16;}
      else if(n===0) n=end-p;
      if(n<h||n>end-p) throw new Error("invalid size");
      out.push({type:b.toString("latin1",p+4,p+8),start:p+h,end:p+n});p+=n;
    }
    return out;
  }
  try {
    const top=boxes(0,b.length);
    if(top[0]?.type!=="ftyp"||top[0].end-top[0].start<8||!top.some(x=>x.type==="mdat"&&x.end>x.start)) return false;
    const handlers:string[]=[];
    for(const moov of top.filter(x=>x.type==="moov"))
      for(const trak of boxes(moov.start,moov.end).filter(x=>x.type==="trak"))
        for(const mdia of boxes(trak.start,trak.end).filter(x=>x.type==="mdia"))
          for(const h of boxes(mdia.start,mdia.end).filter(x=>x.type==="hdlr")){
            if(h.end-h.start<12) return false;
            handlers.push(b.toString("latin1",h.start+8,h.start+12));
          }
    return handlers.includes("soun")&&!handlers.includes("vide");
  } catch { return false; }
}
// Basic PDF envelope check; native PDFKit performs document parsing.
function isPDF(b: Buffer): boolean {
  return /^%PDF-(?:1\.[0-7]|2\.0)(?:\r|\n)/.test(b.subarray(0,16).toString("latin1")) &&
    /%%EOF[\x00\x09\x0a\x0c\x0d\x20]*$/.test(b.subarray(-1024).toString("latin1"));
}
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
  if(req.method!=="POST"||!["complete","status"].includes(action)) return reply({},400);
  const raw=await req.text();
  if(raw.length>12000) return reply({},413);
  let d; try{d=JSON.parse(raw)}catch{return reply({},400)}
  if(!d||typeof d!=="object") return reply({},400);
  const allowed=(d.circle==="test-music"&&d.category==="music-songs"&&["","music-lessons"].includes(d.folder))||
    (d.circle==="test-learning"&&d.category==="learning-clips"&&["","learning-practice"].includes(d.folder));
  if(!allowed) return reply({},403);
  if(typeof d.title!=="string"||!d.title.trim()||d.title.length>200||typeof d.note!=="string"||d.note.length>2000||
    !Number.isInteger(d.size)||d.size<1||d.size>limit||typeof d.sha256!=="string"||!/^[a-f0-9]{64}$/.test(d.sha256)) return reply({},400);
  const format=d.format===undefined?"mp4":d.format;
  if(format!=="mp4"&&format!=="mp3"&&format!=="m4a"&&format!=="pdf") return reply({},400);
  const metadata={circle:d.circle,category:d.category,folder:d.folder,title:d.title,note:d.note,size:d.size,sha256:d.sha256,...(format!=="mp4"?{format}: {})};
  const finalKey=prefix+(format==="mp3"?"audio.mp3":format==="m4a"?"audio.m4a":format==="pdf"?"document.pdf":"video");
  const signature=hash(JSON.stringify(metadata));
  const existing=await store.getMetadata(finalKey);
  if(existing){
    if(typeof existing.metadata?.signature!=="string") return reply({code:"stored_metadata_unavailable"},409);
    if(existing.metadata.signature!==signature) return reply({code:"already_stored_conflict"},409);
    await Promise.all(Array.from({length:13},(_,i)=>store.delete(prefix+"part-"+i)));
    return reply({stored:true,sha256:d.sha256,alreadyStored:true});
  }
  if(action==="status") return reply({stored:false});
  const parts: Uint8Array[]=[];
  for(let i=0;i<Math.ceil(d.size/chunk);i++){
    const part=await store.get(prefix+"part-"+i,{type:"arrayBuffer"});
    if(!part||part.byteLength!==Math.min(chunk,d.size-i*chunk)) return reply({},409);
    parts.push(new Uint8Array(part));
  }
  const video=Buffer.concat(parts);
  if(hash(video)!==d.sha256||(format==="mp3"?!isMP3(video):format==="m4a"?!isM4A(video):format==="pdf"?!isPDF(video):(video.length<12||video.toString("ascii",4,8)!=="ftyp"))) return reply({},400);
  const result=await store.set(finalKey,new Blob([video]),{onlyIfNew:true,metadata:{signature,format}});
  if(!result.modified){
    const saved=await store.getMetadata(finalKey);
    if(typeof saved?.metadata?.signature!=="string") return reply({code:"stored_metadata_unavailable"},409);
    if(saved.metadata.signature!==signature) return reply({code:"already_stored_conflict"},409);
  }
  await Promise.all(parts.map((_,i)=>store.delete(prefix+"part-"+i)));
  return reply({stored:true,sha256:d.sha256,alreadyStored:!result.modified});
};
export const config: Config={path:"/api/native-video-preview/:id/:action",method:["PUT","POST"],rateLimit:{action:"rate_limit",aggregateBy:"ip",windowSize:60,windowLimit:60}};
