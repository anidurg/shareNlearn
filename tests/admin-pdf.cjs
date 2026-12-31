const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const esbuild = require("esbuild");

function load(path, deps = {}) {
  const { code } = esbuild.transformSync(fs.readFileSync(path, "utf8"), {loader:"ts", format:"cjs"});
  const mod = {exports:{}};
  new Function("module","require",code)(mod, () => deps);
  return mod.exports;
}

const attachments = load("netlify/lib/attachments.ts");
const fields = load("netlify/lib/fields.ts", {...attachments, text: value => String(value ?? "").trim()});
const field = { id:1, required:true, status:"active", kind:"file", uploadKind:"document", maxBytes:1024 };
const answers = (size, name="report.pdf") => new Map([[1, JSON.stringify([{key:"memberId_fileId", name, size}])]]);

test("PDF exemption respects field thresholds, formats and the share budget", () => {
  assert.equal(fields.missingRequired([field], answers(1024)), null);
  assert.equal(fields.missingRequired([field], answers(1025)), field);
  assert.equal(fields.missingRequired([field], answers(1025), true), null);
  assert.equal(fields.missingRequired([field], answers(1025, "doc.docx"), true), field);
  const large = answers(60 * 1024 * 1024);
  assert.equal(fields.tooMuchUploaded([field], large).status, 413);
  assert.equal(fields.tooMuchUploaded([field], large, true), null);
});

test("only authenticated app admins can claim oversized PDFs", async () => {
  let isAppAdmin = false;
  const audio = load("netlify/lib/audio-uploads.ts");
  const api = load("netlify/functions/field-file.mts", {
    ...attachments, ...audio,
    admittedAccess:async () => ({user:{id:"abc"},isAppAdmin}),
    jsonBody:async body => body,
    badRequest:() => new Response(null, {status:400}),
    collectParts:async (id, key, count, ceiling) => ({error:new Response(null, {status:ceiling.bytes === Infinity ? 201 : 413})})
  });
  const body = {name:"report.pdf", uploadId:"abcdefgh", parts:4, isAppAdmin:true};
  assert.equal((await api.default(body)).status, 413);
  assert.equal((await api.default({...body, parts:25})).status, 400);
  isAppAdmin = true;
  assert.equal((await api.default({...body, parts:25})).status, 201);
  assert.equal((await api.default({...body, name:"report.docx"})).status, 413);
});

test("viewer requests successive ranges and reassembles the bytes", async t => {
  const {largePdfBlob} = load("src/largePdf.ts");
  const {bytesResponse} = load("netlify/lib/ranges.ts");
  const bytes = new Uint8Array(4194305);
  bytes[4194304] = 42;
  t.mock.method(global, "fetch", async (_, options) =>
    bytesResponse(bytes, "application/pdf", options.headers.Range));
  const blob = await largePdfBlob("/file", new AbortController().signal);
  assert.equal(blob.size, bytes.length);
  assert.equal(new Uint8Array(await blob.arrayBuffer()).at(-1), 42);
});
