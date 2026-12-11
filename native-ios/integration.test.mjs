import {test} from "node:test";
import assert from "node:assert/strict";
import {nativeApiUrl, nativeApiRequest} from "../src/native-api.ts";
import {attachmentId} from "../netlify/lib/attachment-id.ts";

const origin = "https://share-n-learn-ios-test.netlify.app";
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
test("diagnostics remain read-only", async () => {
  const http = {request:async () => assert.fail("unexpected network request")};
  for (const path of ["/api/native-auth-probe","/api/native-test-circles"]) {
    assert.throws(() => nativeApiUrl(origin,path+"?test"));
    await assert.rejects(nativeApiRequest(http,origin,path,"test",{method:"POST"}), /method/);
  }
});
