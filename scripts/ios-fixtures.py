"""Exercise the isolated API with the dedicated CI identity. No invites or posts."""
import json
import os
import runpy
import urllib.parse
import uuid
from pathlib import Path

request = runpy.run_path("native-ios/test-upload-endpoint.py")["request"]


def check(token):
    def api(route, body=None):
        payload = json.dumps(body).encode() if body is not None else None
        status, data = request("/api/" + route, "POST" if payload else "GET",
                               payload, token, "application/json")
        if status not in (200, 201):
            raise RuntimeError(f"{route.split('/')[0]} HTTP {status}")
        return json.loads(data)

    assert api("my-access")["loggedIn"]
    name = "iPhone import checks"
    circle = next((c for c in api("circles")["circles"] if c["name"] == name), None)
    if circle is None:
        circle = api("circles", {"name": name, "privacy": "private"})["circle"]
    assert circle["role"] == "owner" and circle["privacy"] == "private"
    base = f"circles/{circle['id']}/"
    if not api(base + "folders")["folders"]:
        api(base + "folders", {"name": "WhatsApp imports"})
    assert api(base + "folders")["folders"]
    categories = base + "categories"
    category = next((c for c in api(categories)["categories"] if c["name"] == "Shared files"), None)
    if category is None:
        category = api(categories, {"name": "Shared files"})["category"]
    for kind, label in [("audio", "Recording"), ("video", "Video"), ("document", "PDF")]:
        if not any(f["uploadKind"] == kind for f in category["fields"]):
            field = api(f"{categories}/{category['id']}/fields", {
                "label": label, "kind": "file", "uploadKind": kind, "fileTypes": ["pdf"]
            })["field"]
            assert field["uploadKind"] == kind
    print("Private circle, folder and three upload fields verified", flush=True)
    for ext, mime, route in [("mp3", "audio/mpeg", "field-audio"), ("m4a", "audio/mp4", "field-audio"),
                              ("mp4", "video/mp4", "field-video"), ("pdf", "application/pdf", "field-files")]:
        data = Path("/tmp/check." + ext).read_bytes()
        keys = set()
        for _ in range(2):
            uid = str(uuid.uuid4())
            status, _ = request(f"/api/uploads/{uid}/parts/0", "PUT", data, token, "application/octet-stream")
            assert status == 200, f"Part HTTP {status}"
            file = api(route, {"uploadId": uid, "parts": 1, "contentType": mime, "name": "check." + ext})["file"]
            keys.add(file["key"])
        assert len(keys) == 1
        path = "/api/files/" + keys.pop()
        assert request(path, "GET")[0] == 401
        assert request(path, "GET", token=token) == (200, data)
        print(ext, "duplicate retry, anonymous denial and exact readback passed", flush=True)


credentials = urllib.parse.urlencode({"grant_type": "password", "username": os.environ.pop("IOS_TEST_EMAIL"),
                                      "password": os.environ.pop("IOS_TEST_PASSWORD")}).encode()
status, raw = request("/.netlify/identity/token", "POST", credentials, content_type="application/x-www-form-urlencoded")
assert status == 200, f"Login HTTP {status}"
token = json.loads(raw)["access_token"]
try:
    check(token)
finally:
    request("/.netlify/identity/logout", "POST", b"", token)
