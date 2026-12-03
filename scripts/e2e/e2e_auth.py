"""Shared client + auth checks for the API e2e scripts (run against wrangler dev on port 4300).

    python3 e2e_auth.py            # auth and permission basics
Other scripts import `Client`, `owner()`, `staff()`, `Checks`.
"""
import http.cookiejar
import json
import os
import sys
import uuid
import urllib.error
import urllib.request

BASE = os.environ.get("API", "http://localhost:4300")
def local_db():
    """Path of the local D1 sqlite file, derived from this file's location (no machine-specific paths)."""
    import glob
    root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    found = glob.glob(os.path.join(root, "apps/api/.wrangler/state/v3/d1/miniflare-D1DatabaseObject/*.sqlite"))
    found = [f for f in found if not f.endswith("metadata.sqlite")]
    assert len(found) == 1, f"expected one local D1 file, found {found}"
    return found[0]


PASSWORD = os.environ.get("E2E_PASSWORD", "E2e-Passw0rd-001")
OWNER = "e2e-owner@bagdad.local"
STAFF = "e2e-staff@bagdad.local"


BYPASS = os.environ.get("RATE_LIMIT_BYPASS", "e2e-bypass-token")


class Client:
    def __init__(self, limited=False):
        # Scripts other than e2e_mvp.py skip the public rate limits (the API runs with RATE_LIMIT_BYPASS_TOKEN); limited=True keeps them.
        self.limited = limited
        self.jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))

    def call(self, method, path, body=None, headers=None):
        data = None
        h = {"origin": "http://localhost:3000", **(headers or {})}
        if not self.limited:
            h.setdefault("x-rate-limit-bypass", BYPASS)
        if method == "POST" and path.split("?")[0] in ("/storefront/orders", "/admin/orders"):
            h.setdefault("Idempotency-Key", uuid.uuid4().hex)
        if body is not None:
            data = json.dumps(body).encode()
            h["content-type"] = "application/json"
        req = urllib.request.Request(BASE + path, data=data, method=method, headers=h)
        try:
            with self.opener.open(req) as res:
                raw = res.read()
                return res.status, (json.loads(raw) if raw else None)
        except urllib.error.HTTPError as e:
            raw = e.read()
            try:
                return e.code, json.loads(raw)
            except Exception:
                return e.code, {"raw": raw.decode(errors="replace")}

    def get(self, path):
        # The public catalog is edge cached for a minute: a nonce keeps every test read fresh.
        if path.startswith("/storefront/") and "orders" not in path and "settings" not in path:
            path += ("&" if "?" in path else "?") + f"_={uuid.uuid4().hex}"
        return self.call("GET", path)
    def post(self, path, body=None): return self.call("POST", path, body)
    def put(self, path, body=None): return self.call("PUT", path, body)
    def patch(self, path, body=None): return self.call("PATCH", path, body)
    def delete(self, path): return self.call("DELETE", path)


def login(email):
    """Signs in once per run window: the session token is cached in a file (Better Auth rate limits sign-in)."""
    cache = os.path.join(os.path.dirname(os.path.abspath(__file__)), f".session-{email}")
    c = Client()
    if os.path.exists(cache):
        token = open(cache).read().strip()
        c.opener.addheaders.append(("Cookie", f"better-auth.session_token={token}"))
        if c.get("/admin/settings/units")[0] == 200:
            return c
        c = Client()
    status, body = c.post("/api/auth/sign-in/email", {"email": email, "password": PASSWORD})
    assert status == 200, f"login {email}: {status} {body}"
    token = next(cookie.value for cookie in c.jar if cookie.name == "better-auth.session_token")
    open(cache, "w").write(token)
    return c


def adjust(client, reason, items, note=None):
    """POST /admin/inventory/adjustments. items: [(variant_id, delta)] or [(variant_id, ("counted", n))]."""
    body = {"items": [{"variantId": v, "counted": x[1]} if isinstance(x, tuple) else {"variantId": v, "delta": x} for v, x in items]}
    if reason is not None:
        body["reason"] = reason
    if note is not None:
        body["note"] = note
    return client.post("/admin/inventory/adjustments", body)


def owner(): return login(OWNER)
def staff(): return login(STAFF)
def anonymous(limited=False): return Client(limited)


class Checks:
    def __init__(self, name):
        self.name, self.passed, self.failed = name, 0, []

    def ok(self, cond, label, detail=""):
        if cond:
            self.passed += 1
            print(f"  PASS {label}")
        else:
            self.failed.append(label)
            print(f"  FAIL {label} {detail}")

    def eq(self, actual, expected, label):
        self.ok(actual == expected, label, f"(expected {expected!r}, got {actual!r})")

    def done(self):
        print(f"{self.name}: {self.passed} passed, {len(self.failed)} failed")
        if self.failed:
            print("FAILED:", *self.failed, sep="\n  ")
            sys.exit(1)


if __name__ == "__main__":
    t = Checks("auth")
    anon = anonymous()
    t.eq(anon.get("/admin/settings/units")[0], 401, "units list needs a session")
    t.eq(anon.get("/admin/products")[0], 401, "products need a session")
    t.eq(anon.post("/admin/inventory/adjustments", {"reason": "received", "items": [{"variantId": "x", "delta": 1}]})[0], 401, "stock adjustment needs a session")
    t.eq(anon.get("/admin/inventory")[0], 401, "inventory list needs a session")
    t.eq(anon.get("/admin/inventory/lookup?barcode=x")[0], 401, "barcode lookup needs a session")
    t.eq(anon.get("/storefront/catalog")[0], 200, "catalog is public")
    t.eq(login(OWNER).get("/admin/settings/units")[0], 200, "owner reads units")
    t.eq(login(STAFF).get("/admin/settings/units")[0], 200, "staff reads units")
    bad = Client()
    t.eq(bad.post("/api/auth/sign-in/email", {"email": OWNER, "password": "wrong-password-1"})[0] in (401, 400), True, "wrong password refused")
    t.done()
