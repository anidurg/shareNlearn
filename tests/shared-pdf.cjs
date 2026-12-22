const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const esbuild = require("esbuild");

function load(path, deps = {}) {
  const {code} = esbuild.transformSync(fs.readFileSync(path, "utf8"), {loader:"ts", format:"cjs"});
  const mod = {exports:{}};
  new Function("module","require",code)(mod, () => deps);
  return mod.exports;
}

test("Shared PDFs require a current visible attachment on the exact item", async () => {
  const key = "memberId_documentId";
  const file = {key, name:"Example.pdf", size:8};
  const row = {kind:"file", uploadKind:"document", value:JSON.stringify([file])};
  const item = {fieldValues:[row]};
  let view = {item}, live = true, reads = 0, type = "application/pdf";
  const handler = load("netlify/functions/shared-pdf.mts", {
    ...load("netlify/lib/attachments.ts"), ...load("netlify/lib/ranges.ts"),
    shareTokenFrom:p=>p.token, shareByToken:async()=>live ? {} : null,
    admittedUser:async()=>null, myCircleIds:async()=>[], sharedItem:async()=>view,
    attachmentStore:()=>({getWithMetadata:async()=>{
      reads++;
      return {metadata:{contentType:type,name:file.name},data:new TextEncoder().encode("%PDF-1.7").buffer};
    }}), recordServed:async()=>{}, uploaderOf:()=>"memberId",
  }).default;
  const get = (id=key,headers={}) => handler(new Request("https://example.org",{headers}),{params:{token:"a".repeat(24),key:id}});
  const full = await get();
  assert.equal(full.status,200);
  assert.match(full.headers.get("cache-control"),/no-store/);
  assert.equal(await full.text(),"%PDF-1.7");
  row.value = JSON.stringify(file);
  const partial = await get(key,{range:"bytes=0-3"});
  assert.equal(partial.status,206);
  assert.equal(await partial.text(),"%PDF");
  assert.equal((await get("unrelated_key")).status,404);
  for (view of [null,{item,locked:true},{item:null},{item:{fieldValues:[]}},{item:{fieldValues:[{...row,kind:"text"}]}}]) {
    assert.equal((await get()).status,404);
  }
  view={item};
  live=false;
  assert.equal((await get()).status,404);
  assert.equal(reads,2);
  live=true;
  type="text/html";
  assert.equal((await get()).status,404);
});
