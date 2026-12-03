"""Spec 005 (customer SMS OTP login) end to end against wrangler dev on port 4300 started with
`--var RATE_LIMIT_BYPASS_TOKEN:e2e-bypass-token`, stdout in $WRANGLER_LOG (default wrangler-005.log next to this file):
the console SMS provider prints each code there, which is how the script reads it.
Covers send and verify, wrong code, expiry, lockout, cooldown and rate limits (phone, client, verify), the guest order
link, saved addresses, blocked customers, cookie flags, CSRF origin check, an admin route rejecting a customer session
(and the reverse), sign out, parallel verify and parallel guesses, and the Better Auth get-session rate limit fix.
Test rows use phones +8801799xxxxxx and orders named E2E; run e2e_cleanup.py afterwards."""
import concurrent.futures
import glob
import json
import os
import re
import sqlite3
import time
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timedelta, timezone

from e2e_auth import BASE, Checks, Client, anonymous, owner

t = Checks("otp")
HERE = os.path.dirname(os.path.abspath(__file__))
LOG = os.environ.get("WRANGLER_LOG", os.path.join(HERE, "wrangler-005.log"))
DB = glob.glob("/Users/shahjalal/workspace/sosthirbazar/apps/api/.wrangler/state/v3/d1/miniflare-D1DatabaseObject/9ba2*.sqlite")[0]
ORIGIN = "http://localhost:3001"
RUN = uuid.uuid4().int % 9000 + 1000


def phone(n):
    return f"017990{RUN % 100:02d}{n:02d}{RUN // 100:02d}"[:11]


def e164(local):
    return "+880" + local[1:]


def sql(query, *args, write=False):
    c = sqlite3.connect(DB, timeout=30)
    try:
        rows = c.execute(query, args).fetchall()
        if write:
            c.commit()
        return rows
    finally:
        c.close()


def iso(delta_seconds):
    return (datetime.now(timezone.utc) + timedelta(seconds=delta_seconds)).strftime("%Y-%m-%dT%H:%M:%S.000Z")


def code_for(local, since=0):
    """The latest code the console provider printed for this phone (after log offset `since`)."""
    for _ in range(50):
        with open(LOG, "rb") as f:
            f.seek(since)
            text = f.read().decode(errors="replace")
        found = [json.loads(m)["text"] for m in re.findall(r'^\{"level":"info","msg":"sms \(console provider\)".*$', text, re.M) if json.loads(m)["to"] == e164(local)]
        if found:
            return re.search(r"\b(\d{6})\b", found[-1]).group(1)
        time.sleep(0.1)
    raise AssertionError(f"no SMS logged for {local}")


def logsize():
    return os.path.getsize(LOG)


def wrong(code):
    return "000000" if code != "000000" else "111111"


def api(client=None, bypass=True):
    c = client or Client(limited=not bypass)
    return c


def send(c, local, **extra):
    return c.post("/account/otp/send", {"phone": local, **extra})


def verify(c, local, code):
    return c.post("/account/otp/verify", {"phone": local, "code": code})


def rewind_send(local, seconds=120):
    sql("update customer_otp_challenges set sent_at = ? where phone = ?", iso(-seconds), e164(local), write=True)


def raw(method, path, body=None, headers=None):
    h = {"origin": ORIGIN, **(headers or {})}
    data = json.dumps(body).encode() if body is not None else None
    if body is not None:
        h["content-type"] = "application/json"
    req = urllib.request.Request(BASE + path, data=data, method=method, headers=h)
    try:
        with urllib.request.urlopen(req) as res:
            payload = res.read()
            return res.status, (json.loads(payload) if payload else None), res.headers
    except urllib.error.HTTPError as e:
        payload = e.read()
        return e.code, json.loads(payload) if payload else None, e.headers


def clear_counters():
    sql("delete from rate_limit_counters", write=True)


def away_from_window(seconds):
    """Wait out the last 3 seconds of a fixed counter window so a test is not split across two windows."""
    left = seconds - (time.time() % seconds)
    if left < 4:
        time.sleep(left + 0.2)


o = owner()
sf = anonymous()
s, cat = sf.get("/storefront/catalog")
zone = cat["deliveryZones"][0]["id"]
variant = cat["products"][0]["defaultVariantId"]
placed = []


def guest_order(local, name="E2E OTP Guest", address="E2E road 7, Dhaka"):
    s, b = sf.post("/storefront/orders", {"customerName": name, "customerPhone": local, "deliveryZoneId": zone, "deliveryAddress": address, "items": [{"variantId": variant, "quantity": 1}], "payment": {"method": "cod"}})
    assert s == 201, (s, b)
    placed.append(b["orderNumber"])
    return b["orderNumber"]


def login(local):
    c = Client()
    s, b = send(c, local)
    assert s == 200, (s, b)
    s, b = verify(c, local, code_for(local, since=0 if False else max(0, logsize() - 4000)))
    assert s == 200, (s, b)
    return c


def fresh_login(local):
    c = Client()
    before = logsize()
    rewind_send(local) if sql("select 1 from customer_otp_challenges where phone=?", e164(local)) else None
    s, b = send(c, local)
    assert s == 200, (s, b)
    s, b = verify(c, local, code_for(local, before))
    assert s == 200, (s, b)
    return c


clear_counters()
sql("delete from customer_otp_challenges", write=True)

print("validation and CSRF")
c = Client()
t.eq(send(c, "12345")[0], 400, "invalid number is refused")
t.eq(c.post("/account/otp/send", {"phone": "01712345678", "lang": "xx"})[0], 400, "unknown language is refused")
t.eq(c.call("POST", "/account/otp/send", {"phone": phone(1)}, headers={"origin": "https://evil.example"})[0], 403, "foreign Origin is refused (CSRF)")
t.eq(c.get("/account/me")[0], 401, "me needs a session")
t.eq(c.get("/account/orders")[0], 401, "orders need a session")
t.eq(c.get("/account/addresses")[0], 401, "addresses need a session")
t.eq(c.post("/account/otp/verify", {"phone": phone(1), "code": "abc"})[1]["code"], "OTP_INVALID", "non numeric code is refused")
t.eq(verify(c, phone(1), "123456")[1]["code"], "OTP_EXPIRED", "verify without a sent code says expired or never sent")

print("send, wrong code, verify, cookie flags")
P1 = phone(10)
guest_order(P1)  # a past guest order for P1 before the account exists
before = logsize()
s, b = send(c, P1, lang="en")
t.eq((s, b["sent"], b["expiresInSeconds"], b["resendInSeconds"]), (200, True, 300, 60), "send answers 200 with the lifetimes")
text = open(LOG, "rb").read()[before:].decode(errors="replace")
t.ok("your login code is" in text, "English message used for lang=en")
code = code_for(P1, before)
row = sql("select code_hash, attempts, expires_at, sent_at from customer_otp_challenges where phone=?", e164(P1))[0]
t.ok(len(row[0]) == 64 and code not in row[0] and row[1] == 0, "only a 64 char hash is stored, attempts 0")
ttl = (datetime.strptime(row[2], "%Y-%m-%dT%H:%M:%S.%fZ") - datetime.strptime(row[3], "%Y-%m-%dT%H:%M:%S.%fZ")).total_seconds()
t.eq(ttl, 300, "code lives 5 minutes")
s, b = verify(c, P1, wrong(code))
t.eq((s, b["code"], b["attemptsLeft"]), (400, "OTP_INVALID", 4), "wrong code: 400 OTP_INVALID with 4 attempts left")
s, b, h = raw("POST", "/account/otp/verify", {"phone": P1, "code": code})
cookie = h.get("set-cookie") or ""
t.eq(s, 200, "right code signs in")
t.ok("sosthirbazar_customer=" in cookie and "HttpOnly" in cookie and "SameSite=Lax" in cookie and "Path=/" in cookie and "Max-Age=2592000" in cookie, "session cookie is HttpOnly, SameSite=Lax, 30 days", cookie)
t.ok(b["customer"]["phone"] == e164(P1) and b["customer"]["name"] == "E2E OTP Guest", "login links the existing guest customer (same row, name kept)")
t.eq(sql("select count(*) from customer_otp_challenges where phone=?", e164(P1))[0][0], 0, "the code is consumed")
token = re.search(r"sosthirbazar_customer=([^;]+)", cookie).group(1)
t.ok(sql("select count(*) from customer_sessions where token_hash = ?", token)[0][0] == 0 and sql("select count(*) from customer_sessions")[0][0] >= 1, "the raw token is not stored")
s, b = verify(c, P1, code)
t.eq(b["code"], "OTP_EXPIRED", "the same code cannot be used twice")

print("session, orders link, addresses, name")
me = Client()
me.opener.addheaders.append(("Cookie", f"sosthirbazar_customer={token}"))
s, b = me.get("/account/me")
t.eq((s, b["customer"]["phone"]), (200, e164(P1)), "me returns the customer")
s, b = me.get("/account/orders")
t.eq((s, b["total"], b["all"], [r["orderNumber"] for r in b["rows"]]), (200, 1, 1, [placed[0]]), "the past guest order is listed (linked by phone)")
t.ok(b["rows"][0]["totalAmount"] > 0 and b["rows"][0]["itemCount"] == 1 and b["facets"]["status"].get("pending") == 1, "order row has total, item count and status facet")
t.eq(me.get("/account/orders?status=delivered")[1]["total"], 0, "status filter works")
t.eq(me.get(f"/account/orders?q={placed[0][-4:]}")[1]["total"], 1, "search by order number works")
s, b = me.get(f"/account/orders/{placed[0]}")
t.eq((s, b["orderNumber"], len(b["items"])), (200, placed[0], 1), "order detail opens")
P2 = phone(11)
other = guest_order(P2, address="E2E road 8, Dhaka")
t.eq(me.get(f"/account/orders/{other}")[0], 404, "another customer's order is 404")
t.eq(me.get("/account/orders/NOPE-1")[0], 404, "unknown order is 404")
s, b = me.get("/account/addresses")
t.ok(s == 200 and len(b["addresses"]) == 1 and b["addresses"][0]["addressLine1"] == "E2E road 7, Dhaka" and b["addresses"][0]["isDefault"], "saved address from the guest order")
t.eq(me.patch("/account/me", {"name": "E2E OTP Renamed"})[1]["customer"]["name"], "E2E OTP Renamed", "name can be changed")
t.eq(me.patch("/account/me", {"name": "x"})[0], 400, "short name refused")
s, b = guest_order(P1, name="E2E OTP Guest") and me.get("/account/orders")
t.eq(b["total"], 2, "a later guest order with the same phone shows up too")

print("admin sees the account; customer session cannot use /admin")
s, b = o.get("/admin/customers?q=" + P1[-6:])
cid = sql("select id from customers where phone=?", e164(P1))[0][0]
s, b = o.get(f"/admin/customers/{cid}")
t.eq((s, b["account"]["hasAccount"], bool(b["account"]["createdAt"])), (200, True, True), "admin detail: has account")
gid = sql("select id from customers where phone=?", e164(P2))[0][0]
t.eq(o.get(f"/admin/customers/{gid}")[1]["account"], {"hasAccount": False, "createdAt": None}, "admin detail: guest customer has no account")
for path in ("/admin/customers", "/admin/orders", "/admin/products", "/admin/settings/units", "/admin/inventory"):
    t.eq(me.get(path)[0], 401, f"customer session rejected on {path}")
t.eq(me.post("/admin/inventory/adjustments", {"reason": "received", "items": []})[0], 401, "customer session rejected on admin write")
t.eq(me.post("/media/upload", {})[0], 401, "customer session rejected on media upload")
s, b = me.get("/api/auth/get-session")
t.ok(s == 200 and not b, "Better Auth sees no session for a customer cookie")
t.eq(sql("select count(*) from user where email like '%' || ?", P1[-6:])[0][0], 0, "no user row for a customer")
t.eq(o.get("/account/me")[0], 401, "an admin session is not a customer session")
t.eq(o.get("/account/orders")[0], 401, "an admin session cannot read /account/orders")
t.eq(sql("select count(*) from user where role not in ('owner','staff')")[0][0], 0, "every user is owner or staff")

print("sign out")
s, b, h = raw("POST", "/account/logout", None, {"cookie": f"sosthirbazar_customer={token}"})
t.eq((s, b), (200, {"ok": True}), "logout answers ok")
t.ok("sosthirbazar_customer=;" in (h.get("set-cookie") or "") or "Max-Age=0" in (h.get("set-cookie") or ""), "logout clears the cookie", h.get("set-cookie"))
t.eq(me.get("/account/me")[0], 401, "the old token no longer works")
t.eq(sql("select count(*) from customer_sessions where customer_id=?", cid)[0][0], 0, "the session row is gone")
t.eq(raw("POST", "/account/logout")[0], 200, "logout without a session is fine")

print("expiry")
P3 = phone(12)
before = logsize()
send(c, P3)
code = code_for(P3, before)
sql("update customer_otp_challenges set expires_at = ? where phone = ?", iso(-1), e164(P3), write=True)
s, b = verify(c, P3, code)
t.eq((s, b["code"]), (400, "OTP_EXPIRED"), "an expired code is refused even when right")
rewind_send(P3)
before = logsize()
t.eq(send(c, P3)[0], 200, "a new code can be requested after expiry")
s, b = verify(c, P3, code_for(P3, before))
t.eq((s, b["customer"]["name"]), (200, P3), "the new code works; a phone with no orders gets a customer named by its number")

print("lockout")
P4 = phone(13)
before = logsize()
send(c, P4)
code = code_for(P4, before)
res = [verify(c, P4, wrong(code)) for _ in range(5)]
t.eq([r[0] for r in res], [400, 400, 400, 400, 429], "five wrong codes: four 400, the fifth locks (429)")
t.eq(res[4][1]["code"], "OTP_LOCKED", "lock code OTP_LOCKED")
s, b, h = raw("POST", "/account/otp/verify", {"phone": P4, "code": code})
t.eq((s, b["code"]), (429, "OTP_LOCKED"), "even the right code is refused while locked")
t.ok(int(h.get("retry-after") or 0) > 800, "Retry-After says about 15 minutes", h.get("retry-after"))
rewind_send(P4)
s, b = send(c, P4)
t.eq((s, b["code"]), (429, "OTP_LOCKED"), "sending is refused while locked")
t.eq(sql("select attempts from customer_otp_challenges where phone=?", e164(P4))[0][0], 5, "attempts stop at the limit")
sql("update customer_otp_challenges set locked_until = ? where phone = ?", iso(-1), e164(P4), write=True)
before = logsize()
t.eq(send(c, P4)[0], 200, "after the lock ends a new code can be sent")
t.eq(sql("select attempts, locked_until from customer_otp_challenges where phone=?", e164(P4))[0], (0, None), "a new code resets attempts and the lock")
t.eq(verify(c, P4, code_for(P4, before))[0], 200, "and it works")

print("cooldown and rate limits")
clear_counters()
away_from_window(600)
P5 = phone(14)
lim = Client(limited=True)
before = logsize()
t.eq(send(lim, P5)[0], 200, "first send")
s, b, h = raw("POST", "/account/otp/send", {"phone": P5})
t.eq((s, b["code"]), (429, "OTP_COOLDOWN"), "second send within 60 s: OTP_COOLDOWN")
t.ok(0 < int(h.get("retry-after") or 0) <= 60, "cooldown Retry-After at most 60", h.get("retry-after"))
rewind_send(P5)
t.eq(send(lim, P5)[0], 200, "second send after the cooldown")
rewind_send(P5)
t.eq(send(lim, P5)[0], 200, "third send")
rewind_send(P5)
s, b = send(lim, P5)
t.eq((s, b["code"]), (429, "RATE_LIMITED"), "fourth send in 10 minutes: per phone RATE_LIMITED")
t.eq(send(lim, phone(15))[0], 200, "another phone is not affected by that phone's limit")
clear_counters()
away_from_window(3600)
statuses = [send(lim, phone(20 + i))[0] for i in range(12)]
t.eq(statuses, [200] * 10 + [429, 429], "per client: 10 sends per hour, then 429")
clear_counters()
away_from_window(600)
statuses = [verify(lim, phone(40 + i), "123456")[0] for i in range(32)]
t.eq(statuses, [400] * 30 + [429, 429], "per client: 30 verifies per 10 minutes, then 429")
clear_counters()

print("blocked customers")
P6 = phone(16)
guest_order(P6)
blocked = fresh_login(P6)
bid = sql("select id from customers where phone=?", e164(P6))[0][0]
t.eq(blocked.get("/account/me")[0], 200, "signed in before blocking")
t.eq(o.patch(f"/admin/customers/{bid}", {"status": "blocked"})[0], 200, "admin blocks the customer")
t.eq(blocked.get("/account/me")[0], 401, "blocking signs the customer out")
t.eq(sql("select count(*) from customer_sessions where customer_id=?", bid)[0][0], 0, "blocking deletes the sessions")
rewind_send(P6)
s, b = send(c, P6)
t.eq((s, b["code"]), (403, "FORBIDDEN"), "a blocked customer cannot request a code")
t.eq(o.patch(f"/admin/customers/{bid}", {"status": "active"})[0], 200, "admin unblocks")
t.eq(fresh_login(P6).get("/account/me")[0], 200, "the customer can sign in again")

print("parallel")
P7 = phone(17)
before = logsize()
with concurrent.futures.ThreadPoolExecutor(8) as ex:
    sends = list(ex.map(lambda _: send(Client(), P7), range(8)))
t.eq(sorted(r[0] for r in sends), [200] + [429] * 7, "8 parallel sends: exactly one goes out")
t.eq(len(re.findall(re.escape(e164(P7)), open(LOG, "rb").read()[before:].decode(errors="replace"))), 1, "and only one SMS was logged")
code = code_for(P7, before)
with concurrent.futures.ThreadPoolExecutor(12) as ex:
    results = list(ex.map(lambda _: (lambda cl: (verify(cl, P7, code), cl))(Client()), range(12)))
wins = [r for r, cl in results if r[0] == 200]
t.eq(len(wins), 1, "12 parallel verifies of the right code: exactly one session")
t.eq(sorted(r[0] for r, cl in results if r[0] != 200), [400] * 11, "the others are refused with 400")
t.eq(sql("select count(*) from customer_sessions where customer_id = (select id from customers where phone=?)", e164(P7))[0][0], 1, "one session row")
P8 = phone(18)
before = logsize()
send(c, P8)
code = code_for(P8, before)
with concurrent.futures.ThreadPoolExecutor(20) as ex:
    guesses = list(ex.map(lambda _: verify(Client(), P8, wrong(code)), range(20)))
t.ok(sum(1 for r in guesses if r[0] == 400 and r[1]["code"] == "OTP_INVALID") <= 5, "20 parallel wrong guesses: at most 5 are counted")
t.eq(sql("select attempts from customer_otp_challenges where phone=?", e164(P8))[0][0], 5, "attempts never pass 5")
t.eq(verify(c, P8, code)[1]["code"], "OTP_LOCKED", "and the right code is then locked out")

print("Better Auth rate limits: get-session free, sign-in strict")
sql("delete from rate_limit", write=True)
codes = [o.get("/api/auth/get-session")[0] for _ in range(150)]
t.eq(set(codes), {200}, "150 get-session calls in a row are never rate limited")
t.eq(o.get("/admin/settings/units")[0], 200, "admin still works after the burst")
bad = Client()
codes = [bad.post("/api/auth/sign-in/email", {"email": "nobody@sosthirbazar.local", "password": "wrong-password-1"})[0] for _ in range(7)]
t.ok(codes[:5] == [401] * 5 and codes[5] == 429 and codes[6] == 429, "sign-in stays strict: 5 tries then 429", str(codes))
sql("delete from rate_limit", write=True)

print("cleanup of this script's orders")
for number in placed:
    oid = sql("select id from orders where order_number=?", number)[0][0]
    st = o.patch(f"/admin/orders/{oid}/status", {"orderStatus": "cancelled"})[0]
    if st != 200:
        print("  could not cancel", number, st)
t.done()
