import test from "node:test";
import assert from "node:assert/strict";
import { imageUrl } from "../netlify/lib/image-url.ts";

for (const kind of ["photos", "circle-covers"]) {
  test(kind + " loads from the production site in the bundled iOS app", () => {
    process.env.SITE_NAME = "share-n-learn"; delete process.env.NETLIFY_DEV;
    const url = new URL(imageUrl(kind, "member_uuid"), "capacitor://localhost/");
    assert.equal(url.href, "https://share-n-learn.netlify.app/api/" + kind + "/member_uuid");
  });
  test(kind + " stays within the other site", () => {
    process.env.SITE_NAME = "other-site";
    assert.equal(imageUrl(kind, "a/b"), "/api/" + kind + "/a%2Fb");
  });
}
