import {test} from "node:test";
import assert from "node:assert/strict";
import {nativeApiUrl, nativeApiRequest} from "../src/native-api.ts";
import {attachmentId} from "../netlify/lib/attachment-id.ts";

const origin = "https://share-n-learn.netlify.app";
test("restrict native credentials to isolated API routes", () => {
  for (const path of ["https://example.org/api/files","//example.org","/api/../admin","/api/%2e%2e/settings","/api/foo#test","/api/\\bad"]) {
    assert.throws(() => nativeApiUrl(origin,path));
  }
  assert.throws(() => nativeApiUrl("https://example.org","/api/my-access"));
  assert.equal(nativeApiUrl(origin,"/api/circles/12/folders?circleId=12"),origin+"/api/circles/12/folders?circleId=12");
});
test("binary upload preserves all bytes and blocks redirects",async () => {
  const bytes = Uint8Array.from({length:65537},(_,i)=>i%256);
  const http = {async request(r){
    assert.equal(r.dataType,"file");
    assert.equal(r.headers["Content-Type"],"application/octet-stream");
    assert.equal(r.headers.authorization,"Bearer test");
    assert.equal(r.disableRedirects,true);
    assert.deepEqual(Buffer.from(r.data,"base64"),Buffer.from(bytes));
    return {status:201,data:{ok:true}};
  }};
  const result=await nativeApiRequest(http,origin,"/api/uploads/abc/parts/0","test",{
    method:"PUT",body:new Blob([bytes]),headers:{"Content-Type":"application/octet-stream"}
  });
  assert.deepEqual(await result.json(),{ok:true});
});
test("no credential override or redirected response",async()=>{
  const http={request:async()=>({status:302})};
  await assert.rejects(nativeApiRequest(http,origin,"/api/my-access","test"),/redirect/);
  await assert.rejects(nativeApiRequest(http,origin,"/api/my-access","test",{headers:{authorization:"bad"}}),/header/);
});
test("retries reuse an attachment only for matching member, metadata and content",()=>{
  const id=(user="abc",name="ಕನ್ನಡ.pdf",data=[1,2])=>attachmentId(user,name,"application/pdf",new Uint8Array(data));
  assert.equal(id(),id());
  assert.notEqual(id(),id("def"));
  assert.notEqual(id(),id("abc","other.pdf"));
  assert.notEqual(id(),id("abc",undefined,[2,1]));
});
test("production rejects test routes and test hosts", async () => {
  assert.throws(() => nativeApiUrl("https://share-n-learn-ios-test.netlify.app","/api/my-access"));
  for (const path of ["/api/native-auth-probe","/api/native-test-circles"]) {
    assert.throws(() => nativeApiUrl(origin,path+"?test"));
    assert.throws(() => nativeApiUrl(origin,path));
  }
});

import {localImport, watchImports} from "../src/ios-inbox.ts";
const tick = () => new Promise(resolve => setImmediate(resolve));
test("inbox handles launch, foreground and dismissal without reopening a draft", async () => {
  const events = new EventTarget();
  const visibility = Object.assign(new EventTarget(), {visibilityState: "visible"});
  let files = [{id:"first"}, {id:"second"}];
  const shown = [];
  const stop = watchImports(events, visibility, async () => files, new Set(),
    items => shown.push(items.map(item => item.id)), assert.fail);
  await tick();
  assert.deepEqual(shown, [["first","second"]]);
  events.dispatchEvent(new Event("focus"));
  await tick();
  assert.equal(shown.length, 1);
  files = [...files,{id:"audio"}];
  visibility.visibilityState = "hidden";
  visibility.dispatchEvent(new Event("visibilitychange"));
  await tick();
  assert.equal(shown.length, 1);
  visibility.visibilityState = "visible";
  events.dispatchEvent(new Event("ios-active"));
  visibility.dispatchEvent(new Event("visibilitychange"));
  await tick();
  assert.deepEqual(shown[1], ["audio"]);
  assert.equal(shown.length, 2);
  files = [{id:"late"}];
  events.dispatchEvent(new Event("focus"));
  stop();
  await tick();
  assert.equal(shown.length, 2);
});
test("all four details screens use local metadata until the user requests upload", async () => {
  for (const format of ["mp3","m4a","pdf","mp4"]) {
    let reads = 0;
    const incoming = localImport({id:"abc",format,size:3},{
      async readImport({offset}) { reads++; return {chunk: offset ? "Aw==" : "AQI="}; },
      async previewPendingVideo({id}) { assert.equal(id,"abc"); },
    });
    assert.equal(incoming.file.size,3);
    await incoming.preview();
    assert.equal(reads,0);
    const file = await incoming.loadFile();
    assert.equal(file.name,"WhatsApp-abc."+format);
    assert.deepEqual([...new Uint8Array(await file.arrayBuffer())],[1,2,3]);
    assert.equal(reads,2);
  }
});

import { destinations } from "../src/share-destinations.ts";
test("700 KB WhatsApp M4A uses Songs without an extra upload field", async () => {
  const clip = localImport({id:"test",format:"m4a",size:700*1024}, {});
  assert.equal(clip.file.type,"audio/mp4");
  const audio = {uploadKind:"audio", file:clip.file, fileType:null};
  const song = {itemType:"song", fields:[]};
  const field = {kind:"file", uploadKind:"audio", maxBytes:null, audioWays:["upload"]};
  const custom = {itemType:null, fields:[field]};
  assert.equal(destinations([song],audio).song, song);
  assert.deepEqual(destinations([custom,song],audio).fields,[custom]);
  assert.equal(destinations([{...song,hidden:true}],audio).song,undefined);
  for (const change of [{hidden:true},{audioWays:["record"]},{uploadKind:"document"},{maxBytes:600*1024}]) {
    assert.deepEqual(destinations([{fields:[{...field,...change}]}],audio).fields,[]);
  }
  for (const uploadKind of ["video","document"]) {
    const candidate = {...audio,uploadKind,fileType:uploadKind==="document"?"pdf":null};
    const category = {fields:[{...field,uploadKind,fileTypes:["pdf"]}]};
    assert.equal(destinations([song],candidate).song,undefined);
    assert.deepEqual(destinations([category],candidate).fields,[category]);
  }
});

test("WhatsApp audio offers one primary recording path and separate shloka fields", () => {
  const field = {kind:"file", uploadKind:"audio", audioWays:["upload"], maxBytes:null};
  const song = {itemType:"song", fields:[field]};
  const shloka = {itemType:null, name:"Shlokas", fields:[field]};
  const pdf = {itemType:null, name:"Readings", fields:[{...field,uploadKind:"document",fileTypes:["pdf"]}]};
  for (const format of ["m4a","mp3"]) {
    const {file} = localImport({format,id:"local",size:700*1024},{});
    const options = destinations([song,shloka,pdf],{file,uploadKind:"audio",fileType:null});
    assert.equal(options.song,song);
    assert.deepEqual(options.fields,[shloka]);
  }
  const options = destinations([song,shloka,pdf],{file:{size:1000},uploadKind:"document",fileType:"pdf"});
  assert.equal(options.song,undefined);
  assert.deepEqual(options.fields,[pdf]);
});
