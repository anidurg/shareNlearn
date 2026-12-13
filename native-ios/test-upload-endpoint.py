"""Isolated synthetic endpoint test; never print credentials or response bodies."""
import hashlib
import json
import os
import urllib.error
import urllib.parse
import urllib.request

ORIGIN = "https://share-n-learn-ios-test.netlify.app"
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

opener = urllib.request.build_opener(NoRedirect())
def request(path, method, body=None, token=None, content_type=None):
    headers = {"Accept": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    if content_type:
        headers["Content-Type"] = content_type
    req = urllib.request.Request(ORIGIN + path, data=body, headers=headers, method=method)
    try:
        with opener.open(req, timeout=45) as response:
            return response.status, response.read()
    except urllib.error.HTTPError as error:
        return error.code, b""

def expect(label, actual, expected):
    if actual != expected:
        raise RuntimeError(f"{label}: expected HTTP {expected}, got {actual}")
    print(label + ": PASS", flush=True)

def main():
    base = "/api/native-test-upload/"
    binary = "application/octet-stream"
    expect("anonymous upload", request(base+"0", "PUT", b"x", content_type=binary)[0], 401)
    expect("invalid token", request(base+"0", "PUT", b"x", "invalid.authentication.token", binary)[0], 401)
    credentials = urllib.parse.urlencode({"grant_type":"password","username":os.environ.pop("IOS_TEST_EMAIL"),"password":os.environ.pop("IOS_TEST_PASSWORD")}).encode()
    status, raw = request("/.netlify/identity/token", "POST", credentials, content_type="application/x-www-form-urlencoded")
    expect("test login", status, 200)
    token = json.loads(raw)["access_token"]
    del credentials, raw
    try:
        def put(index, data, kind=binary):
            return request(base+str(index), "PUT", data, token, kind)
        def complete():
            return request(base+"complete", "POST", b"", token)
        parts = [b"A"*(4*1024*1024), b"B"*(4*1024*1024), b"C"*17]
        expect("invalid index", put(3,b"x")[0],400)
        expect("incorrect content type", put(2,parts[2],"text/plain")[0],415)
        expect("incorrect size", put(2,b"x")[0],400)
        expect("incorrect content", put(2,b"X"*17)[0],400)
        # A previous interrupted run may have left valid fixture parts.
        status, _ = complete()
        if status not in (200,409):
            raise RuntimeError("initial fixture check failed")
        for index, part in enumerate(parts):
            status, raw = put(index,part)
            expect(f"valid part {index}",status,200)
            if json.loads(raw) != {"index":index,"bytes":len(part)}:
                raise RuntimeError("incorrect part acknowledgement")
        status, raw = complete()
        expect("complete",status,200)
        expected = {"bytes":sum(map(len,parts)), "sha256":hashlib.sha256(b"".join(parts)).hexdigest(),"fixture":True}
        if json.loads(raw) != expected:
            raise RuntimeError("payload checksum or size mismatch")
        print("payload integrity: PASS",flush=True)
        expect("cleanup and missing parts",complete()[0],409)
    finally:
        status, _ = request("/.netlify/identity/logout","POST",b"",token)
        if not 200 <= status < 300:
            raise RuntimeError("test logout failed")

if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        # Only our fixed assertion messages may be printed.
        print(str(error) if type(error) is RuntimeError else "Endpoint test failed: "+type(error).__name__,flush=True)
        raise SystemExit(1)
