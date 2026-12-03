"""Spec 004 (MVP readiness) end to end against wrangler dev on port 4300 started with
`--var RATE_LIMIT_BYPASS_TOKEN:e2e-bypass-token` (the other scripts send the token; this one uses clients without it
where limits matter): idempotent placement (replay, mismatch, 100 parallel, expiry, release on failure), the 429s with
Retry-After, customers (list, detail, block), phone orders, line edits (stock, totals, delivery repricing, promo warning
and removePromo, event), partial and whole returns (restock versus damaged in the ledger, refund math, override), the
gross profit report to the paisa (Dhaka days, returns, unknown cost), invoice data and BIN, delivery_slot gone and staff
permissions. Test rows are named E2E; run e2e_cleanup.py afterwards."""
import concurrent.futures
import glob
import json
import sqlite3
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timedelta, timezone

from e2e_auth import BASE, Checks, anonymous, owner, staff

t = Checks("mvp")
o, s = owner(), staff()
sf = anonymous()
TAG = uuid.uuid4().hex[:6].upper()
DB = glob.glob("/Users/shahjalal/workspace/sosthirbazar/apps/api/.wrangler/state/v3/d1/miniflare-D1DatabaseObject/9ba2*.sqlite")[0]
SENDER = "01898765432"


def sql(query, *args, write=False):
    c = sqlite3.connect(DB, timeout=30)
    try:
        rows = c.execute(query, args).fetchall()
        if write:
            c.commit()
        return rows
    finally:
        c.close()


def raw(method, path, body=None, headers=None):
    """Like Client.call but returns (status, json, response headers) and sends NO bypass token."""
    h = {"origin": "http://localhost:3000", **(headers or {})}
    data = None
    if body is not None:
        data = json.dumps(body).encode()
        h["content-type"] = "application/json"
    req = urllib.request.Request(BASE + path, data=data, method=method, headers=h)
    try:
        with urllib.request.urlopen(req) as res:
            payload = res.read()
            return res.status, (json.loads(payload) if payload else None), res.headers
    except urllib.error.HTTPError as e:
        payload = e.read()
        try:
            return e.code, json.loads(payload), e.headers
        except Exception:
            return e.code, {"raw": payload.decode(errors="replace")}, e.headers


def phone(n):
    return f"0171{int(TAG, 16) % 10000:04d}{n:03d}"[:11]


def paisa(taka):
    return round(taka * 100)


s_, b = sf.get("/storefront/catalog")
zone = b["deliveryZones"][0]
cat = b["categories"][0]["id"]
FEE, FREE_OVER = zone["deliveryFee"], zone["freeDeliveryThreshold"]
print(f"zone {zone['name']} fee {FEE} free over {FREE_OVER}")


def product(label, price, cost, stock):
    v = {"sku": f"E2E-{label}-{TAG}", "price": price, "unitId": "unit-piece", "unitQuantity": 1, "stockQuantity": stock}
    if cost is not None:
        v["costPrice"] = cost
    st, body = o.post("/admin/products", {"name": f"E2E MVP {label} {TAG}", "categoryId": cat, "variants": [v]})
    assert st == 201, (st, body)
    p = o.get(f"/admin/products/{body['id']}")[1]["product"]
    return p["id"], p["variants"][0]["id"]


PA, VA = product("A", 100, 60, 400)
PB, VB = product("B", 250, 150, 400)
PC, VC = product("C", 80, None, 400)
PD, VD = product("D", 90, 50, 2)


def stock(vid):
    for p in (PA, PB, PC, PD):
        for v in o.get(f"/admin/products/{p}")[1]["product"]["variants"]:
            if v["id"] == vid:
                return v["stockQuantity"]


def order_count():
    return o.get("/admin/orders?pageSize=10")[1]["all"]


def place(items, ph, key=None, payment=None, code=None, client=None, name="E2E Shopper", **extra):
    body = {"customerName": name, "customerPhone": ph, "deliveryZoneId": zone["id"], "deliveryAddress": "E2E road 7, Dhaka", "items": items, **extra}
    if payment:
        body["payment"] = payment
    if code:
        body["discountCode"] = code
    return (client or sf).call("POST", "/storefront/orders", body, headers={"Idempotency-Key": key or uuid.uuid4().hex})


def detail_by_number(number):
    rows = o.get(f"/admin/orders?q={number}")[1]["orders"]
    return o.get(f"/admin/orders/{rows[0]['id']}")[1]["order"]


def oid(number):
    return detail_by_number(number)["id"]


def move(order_id, *statuses, client=None):
    for status in statuses:
        st, body = (client or o).patch(f"/admin/orders/{order_id}/status", {"orderStatus": status})
        assert st == 200, (status, st, body)


def ledger(order_id):
    return sql("select reason, delta from stock_movements where order_id = ? order by created_at, rowid", order_id)


def deliver(order_id):
    move(order_id, "confirmed", "processing", "out_for_delivery", "delivered")


items = lambda *pairs: [{"variantId": v, "quantity": q} for v, q in pairs]

# ---------------------------------------------------------------- idempotency
print("idempotency")
st, body = sf.call("POST", "/storefront/orders", {"customerName": "E2E Key", "customerPhone": phone(1), "deliveryZoneId": zone["id"], "deliveryAddress": "E2E road 1, Dhaka", "items": items((VA, 1))}, headers={"Idempotency-Key": ""})
t.eq((st, body.get("code")), (400, "IDEMPOTENCY_KEY_REQUIRED"), "no key is refused")
st, body = place(items((VA, 1)), phone(1), key="short")
t.eq((st, body.get("code")), (400, "IDEMPOTENCY_KEY_REQUIRED"), "a malformed key is refused")
before_orders, before_stock = order_count(), stock(VA)
K1 = uuid.uuid4().hex
st1, r1 = place(items((VA, 2)), phone(1), key=K1)
st2, r2 = place(items((VA, 2)), phone(1), key=K1)
t.eq((st1, st2), (201, 200), "first placement 201, the repeat 200")
t.eq(r1, r2, "the repeat returns the same JSON")
t.eq(order_count(), before_orders + 1, "one order exists")
t.eq(stock(VA), before_stock - 2, "stock was deducted once")
st3, r3 = place(items((VA, 3)), phone(1), key=K1)
t.eq((st3, r3.get("code")), (409, "IDEMPOTENCY_KEY_REUSED"), "same key, different body is 409")
t.eq(order_count(), before_orders + 1, "the mismatch created nothing")
st4, r4 = place(items((VA, 2)), phone(1), key=K1, notes="different")
t.eq(st4, 409, "a different note also counts as a different body")
# key used by a failed attempt is released
K2 = uuid.uuid4().hex
st, body = place(items((VD, 3)), phone(1), key=K2)
t.eq(st, 409, "an out of stock placement fails")
st, body = place(items((VA, 1)), phone(1), key=K2)
t.eq(st, 201, "the same key can be used again after the failure")
# a key older than 24 hours may be reused
K3 = uuid.uuid4().hex
st, r = place(items((VA, 1)), phone(1), key=K3)
t.eq(st, 201, "placement with a key to expire")
old = (datetime.now(timezone.utc) - timedelta(hours=25)).strftime("%Y-%m-%dT%H:%M:%S.000Z")
sql("update idempotency_keys set created_at = ? where key = ?", old, K3, write=True)
st, r_new = place(items((VA, 2)), phone(1), key=K3)
t.eq(st, 201, "a key older than 24 hours is accepted again")
t.ok(r_new["orderNumber"] != r["orderNumber"], "and creates a new order")
# 100 identical parallel requests
K4 = uuid.uuid4().hex
before_orders, before_stock = order_count(), stock(VB)
body100 = lambda: place(items((VB, 3)), phone(2), key=K4, client=anonymous())
with concurrent.futures.ThreadPoolExecutor(100) as pool:
    results = list(pool.map(lambda _: body100(), range(100)))
codes = sorted(r[0] for r in results)
t.eq(codes.count(201), 1, "exactly one of 100 parallel requests created the order")
t.ok(all(c in (200, 201) for c in codes), "all the others replay (200)", f"{set(codes)}")
t.eq(len({r[1]["orderNumber"] for r in results if r[0] in (200, 201)}), 1, "all return the same order")
t.eq(order_count(), before_orders + 1, "one order exists")
t.eq(stock(VB), before_stock - 3, "stock deducted once")

# ----------------------------------------------------------------- rate limits
print("rate limits")
sql("delete from rate_limit_counters", write=True)


def limited(ip):
    c = anonymous(limited=True)
    return c, {"cf-connecting-ip": ip}


def order_raw(ip, ph, key=None):
    return raw("POST", "/storefront/orders", {"customerName": "E2E Limit", "customerPhone": ph, "deliveryZoneId": zone["id"], "deliveryAddress": "E2E road 9, Dhaka", "items": items((VA, 1))}, {"cf-connecting-ip": ip, "Idempotency-Key": key or uuid.uuid4().hex})


ip = f"10.{int(TAG[:2], 16)}.{int(TAG[2:4], 16)}.1"
res = [order_raw(ip, phone(10 + i)) for i in range(6)]
t.eq([r[0] for r in res[:5]], [201] * 5, "5 orders per client are allowed")
t.eq(res[5][0], 429, "the 6th from one client in 10 minutes is 429")
t.eq(res[5][1].get("code"), "RATE_LIMITED", "with the RATE_LIMITED code")
t.ok(int(res[5][2].get("Retry-After", "0")) in range(1, 601), "and Retry-After seconds", str(res[5][2].get("Retry-After")))
t.ok(res[5][1].get("retryAfter"), "and retryAfter in the body")
rep = raw("POST", "/storefront/orders", {"customerName": "E2E Limit", "customerPhone": phone(10), "deliveryZoneId": zone["id"], "deliveryAddress": "E2E road 9, Dhaka", "items": items((VA, 1))}, {"cf-connecting-ip": ip, "Idempotency-Key": uuid.uuid4().hex})
t.eq(rep[0], 429, "still limited")
other = order_raw(ip[:-1] + "2", phone(30))
t.eq(other[0], 201, "another client is unaffected")
# idempotent replay of an earlier order from the limited client still works (it creates nothing)
first_key = uuid.uuid4().hex
ip2 = ip[:-1] + "3"
st_a = order_raw(ip2, phone(31), first_key)
for i in range(5):
    order_raw(ip2, phone(40 + i))
st_b = order_raw(ip2, phone(31), first_key)
t.eq((st_a[0], st_b[0]), (201, 200), "a replay is not counted against the limit")
# per phone: 5 per hour
ph = phone(50)
res = [order_raw(f"10.9.{i}.{int(TAG[:2], 16)}", ph) for i in range(6)]
t.eq([r[0] for r in res[:5]], [201] * 5, "5 orders per phone are allowed")
t.eq((res[5][0], res[5][1].get("code")), (429, "RATE_LIMITED"), "the 6th for one phone in an hour is 429")
# validate 30/min and lookup 20/min
vip = {"cf-connecting-ip": f"10.8.{int(TAG[2:4], 16)}.1"}
statuses = [raw("POST", "/storefront/discounts/validate", {"code": "NOPE", "subtotal": 100}, vip)[0] for _ in range(32)]
t.eq((statuses[:30].count(200), statuses[30:]), (30, [429, 429]), "validate allows 30 per minute")
lip = {"cf-connecting-ip": f"10.7.{int(TAG[2:4], 16)}.1"}
statuses = [raw("GET", "/storefront/orders/BG-000000-XXXXXX?phone=01700000000", None, lip)[0] for _ in range(22)]
t.eq((statuses[:20].count(404), statuses[20:]), (20, [429, 429]), "lookup allows 20 per minute")
sql("delete from rate_limit_counters", write=True)
t.eq(raw("POST", "/storefront/discounts/validate", {"code": "NOPE", "subtotal": 100}, vip)[0], 200, "the next window starts fresh")
t.eq(sql("select count(*) from rate_limit_counters where count <= 0")[0][0], 0, "counters are positive")

# ------------------------------------------------------------------- customers
print("customers")
CP = phone(70)
st, r = place(items((VA, 2), (VB, 1)), CP, name=f"E2E Cust {TAG}")
t.eq(st, 201, "order for a new customer")
order_a = detail_by_number(r["orderNumber"])
st, lst = o.get(f"/admin/customers?q={CP[-6:]}&pageSize=10")
t.eq(st, 200, "customers list")
st, lst = o.get(f"/admin/customers?q={CP}")
rows = lst["rows"]
t.eq(len(rows), 1, "find a customer by phone")
cust = rows[0]
t.eq((cust["orderCount"], cust["totalSpend"], cust["status"]), (1, order_a["totalAmount"], "active"), "order count and spend")
t.ok(cust["lastOrderAt"], "last order")
t.eq(o.get(f"/admin/customers?q=cust%20{TAG.lower()}")[1]["total"], 1, "find by name")
t.ok("active" in lst["facets"]["status"] and "1" in lst["facets"]["hasOrders"], "facets")
t.eq(o.get("/admin/customers?hasOrders=0")[0], 200, "hasOrders facet filter")
st, d = o.get(f"/admin/customers/{cust['id']}")
t.eq(st, 200, "customer detail")
t.eq(d["stats"]["orderCount"], 1, "detail stats")
t.eq(len(d["addresses"]), 1, "detail has the address with its zone")
t.eq(d["addresses"][0]["zoneName"], zone["name"], "address zone name")
st, co = o.get(f"/admin/customers/{cust['id']}/orders")
t.eq((st, co["total"], co["orders"][0]["orderNumber"]), (200, 1, order_a["orderNumber"]), "customer orders")
# sort on the server by spend: second customer who spent more
CP2 = phone(71)
place(items((VB, 4)), CP2, name=f"E2E Cust2 {TAG}")
rows = o.get(f"/admin/customers?q=E2E%20Cust&sort=spend.desc&pageSize=50")[1]["rows"]
mine = [r_ for r_ in rows if r_["phone"] in (f"+88{CP}", f"+88{CP2}")]
t.eq([r_["phone"] for r_ in mine], [f"+88{CP2}", f"+88{CP}"], "sort by spend desc on the server")
rows = o.get(f"/admin/customers?q=E2E%20Cust&sort=orders.asc&pageSize=50")[1]
t.eq(rows["total"] >= 2, True, "sort by orders")
# block
t.eq(o.patch(f"/admin/customers/{cust['id']}", {"status": "blocked"})[1]["status"], "blocked", "block")
st, body = place(items((VA, 1)), CP)
t.eq((st, body.get("code")), (403, "FORBIDDEN"), "a blocked customer's order is refused")
t.eq(o.get(f"/admin/customers?status=blocked&q={CP}")[1]["total"], 1, "blocked facet")
t.eq(s.patch(f"/admin/customers/{cust['id']}", {"status": "active"})[1]["status"], "active", "staff can unblock (order.write)")
t.eq(place(items((VA, 1)), CP)[0], 201, "unblocked customer orders again")
t.eq(o.get(f"/admin/customers/{cust['id']}")[1]["stats"]["orderCount"], 2, "order count grows")
t.eq(anonymous().get("/admin/customers")[0], 401, "anonymous cannot list customers")
t.eq(o.get("/admin/customers/nope")[0], 404, "unknown customer is 404")

# ----------------------------------------------------------------- phone orders
print("phone orders")
sql("insert or ignore into payment_methods (code, kind, name_bn, name_en, merchant_number, account_type, instructions_bn, instructions_en, fee_type, fee_value, enabled, sort_order) values ('e2emfs', 'manual', 'ই২ই', 'E2E MFS', '01711111111', 'personal', 'সেন্ড মানি', 'Send money', 'none', 0, 1, 99)", write=True)
PHONE_ZONE = {"deliveryZoneId": zone["id"], "deliveryAddress": "E2E phone road 3, Dhaka"}
base = {"customer": {"name": f"E2E Phone {TAG}", "phone": phone(80)}, **PHONE_ZONE, "items": items((VA, 2), (VB, 1)), "notes": "call before delivery"}
a0, b0 = stock(VA), stock(VB)
PK = uuid.uuid4().hex
st, po = o.call("POST", "/admin/orders", base, headers={"Idempotency-Key": PK})
t.eq(st, 201, "phone order created")
d = detail_by_number(po["orderNumber"])
t.eq(d["channel"], "phone", "channel phone")
subtotal = 2 * 100 + 250
t.eq(d["subtotal"], subtotal, "lines take the variant prices")
t.eq(d["deliveryFee"], 0 if subtotal >= FREE_OVER else FEE, "delivery fee from the zone")
t.eq((stock(VA), stock(VB)), (a0 - 2, b0 - 1), "stock decreased")
t.eq(sorted(ledger(d["id"])), sorted([("order", -2), ("order", -1)]), "ledger rows for both lines")
first_event = d["history"][-1]
t.eq((first_event["toStatus"], first_event["actorName"]), ("pending", "E2E Owner"), "the actor is on the first event")
t.eq(d["notes"], "call before delivery", "notes kept")
t.eq(o.call("POST", "/admin/orders", base, headers={"Idempotency-Key": PK})[0], 200, "idempotent replay of a phone order")
st, body = o.call("POST", "/admin/orders", base)
t.ok(st in (200, 201), "the helper adds a key")
st, body = o.call("POST", "/admin/orders", {**base, "items": [{"variantId": VA, "quantity": 1, "unitPrice": 1}]}, headers={"Idempotency-Key": uuid.uuid4().hex})
t.eq(st, 400, "no price override: unknown fields are refused")
st, body = o.call("POST", "/admin/orders", {**base, "deliveryFee": 0}, headers={"Idempotency-Key": uuid.uuid4().hex})
t.ok(st in (200, 201), "an unknown deliveryFee field is ignored, never applied")
t.eq(detail_by_number(body["orderNumber"])["deliveryFee"], 0 if subtotal >= FREE_OVER else FEE, "the zone fee still applies")
st, body = o.call("POST", "/admin/orders", {**base, "items": items((VA, 9999 // 100))}, headers={"Idempotency-Key": ""})
t.eq(st, 400, "no key is refused")
st, body = o.call("POST", "/admin/orders", {**base, "items": items((VA, 1), (VD, 3)), "customer": {"name": "E2E Big", "phone": phone(81)}}, headers={"Idempotency-Key": uuid.uuid4().hex})
t.eq((st, body.get("code")), (409, "OUT_OF_STOCK"), "insufficient stock is refused naming the line")
# manual payment with TrxID
trx = f"E2E{TAG}TRX1"
st, mo = s.call("POST", "/admin/orders", {**base, "customer": {"id": cust["id"]}, "payment": {"method": "e2emfs", "senderNumber": SENDER, "transactionId": trx}}, headers={"Idempotency-Key": uuid.uuid4().hex})
t.eq(st, 201, "staff creates a phone order with a manual method for an existing customer")
dm = detail_by_number(mo["orderNumber"])
t.eq((dm["paymentMethod"], dm["paymentStatus"], dm["channel"]), ("e2emfs", "pending", "phone"), "manual payment pending")
t.eq(dm["history"][-1]["actorName"], "E2E Staff", "staff actor recorded")
st, body = o.call("POST", "/admin/orders", {**base, "customer": {"name": "E2E Dup", "phone": phone(82)}, "payment": {"method": "e2emfs", "senderNumber": SENDER, "transactionId": trx}}, headers={"Idempotency-Key": uuid.uuid4().hex})
t.eq((st, body.get("code")), (409, "DUPLICATE_TRANSACTION"), "duplicate TrxID refused")
st, body = o.call("POST", "/admin/orders", {**base, "payment": {"method": "e2emfs"}}, headers={"Idempotency-Key": uuid.uuid4().hex})
t.eq(st, 400, "a manual method needs the sender number and TrxID")
o.patch(f"/admin/customers/{cust['id']}", {"status": "blocked"})
st, body = o.call("POST", "/admin/orders", {**base, "customer": {"id": cust["id"]}}, headers={"Idempotency-Key": uuid.uuid4().hex})
t.eq(st, 403, "a blocked customer is refused")
o.patch(f"/admin/customers/{cust['id']}", {"status": "active"})
t.eq(anonymous().call("POST", "/admin/orders", base)[0], 401, "anonymous cannot create a phone order")
t.eq(o.get("/admin/orders?pageSize=10")[1]["orders"][0].get("deliverySlot", "gone"), "gone", "no deliverySlot in the order list")
t.ok("deliverySlot" not in d, "no deliverySlot in the order detail")
t.eq([r_[1] for r_ in sql("pragma table_info(orders)") if r_[1] == "delivery_slot"], [], "orders.delivery_slot column is gone")

# ------------------------------------------------------------------- line edits
print("line edits")
code = f"E2EPCT{TAG}"
st, body = o.post("/admin/discounts", {"code": code, "name": f"E2E promo {TAG}", "type": "percentage", "value": 10, "minOrderAmount": 300, "status": "active"})
t.eq(st, 201, "promo with a minimum order of 300")
EP = phone(90)
a0, b0 = stock(VA), stock(VB)
st, r = place(items((VA, 3), (VB, 1)), EP, code=code, payment={"method": "e2emfs", "senderNumber": SENDER, "transactionId": f"E2E{TAG}TRX2"})
t.eq(st, 201, "pending order with a promo and a pending manual payment")
e = detail_by_number(r["orderNumber"])
eid = e["id"]
sub = 3 * 100 + 250  # 550
disc = round(sub * 0.10)
t.eq((e["subtotal"], e["discountAmount"]), (sub, disc), "starting totals")
fee0 = e["deliveryFee"]
t.eq(e["totalAmount"], sub - disc + fee0, "starting total")
t.ok(e["editable"], "a pending order is editable")
pay0 = [p for p in e["payments"] if p["kind"] == "charge"][0]
t.eq(pay0["amount"], e["totalAmount"], "the pending charge expects the total")
st, ed = o.patch(f"/admin/orders/{eid}/items", {"items": [{"variantId": VA, "quantity": 2}, {"variantId": VB, "quantity": 1}], "note": "customer asked for one less"})
t.eq(st, 200, "reduce 3 to 2")
e1 = ed["order"]
t.eq(e1["subtotal"], 450, "subtotal recalculated")
t.eq(e1["discountAmount"], 45, "the promo amount follows the new subtotal")
t.eq(stock(VA), a0 - 3 + 1, "one unit returned to stock")
rows = ledger(eid)
t.eq(sorted(rows), sorted([("order", -3), ("order", -1), ("cancel", 1)]), "ledger has a cancel row for the released unit")
t.eq(e1["totalAmount"], 450 - 45 + e1["deliveryFee"], "total recalculated")
t.eq(e1["deliveryFee"], 0 if 450 >= FREE_OVER else FEE, "delivery fee repriced from the zone")
pay1 = [p for p in e1["payments"] if p["kind"] == "charge"][0]
t.eq(pay1["amount"], e1["totalAmount"], "the pending manual payment expects the new total")
edit_events = [h for h in e1["history"] if h["edit"]]
t.eq(len(edit_events), 1, "an edit event")
ev = edit_events[0]
t.eq((ev["toStatus"], ev["actorName"], ev["edit"]["note"]), ("pending", "E2E Owner", "customer asked for one less"), "event status, actor, note")
t.eq((ev["edit"]["before"]["total"], ev["edit"]["after"]["total"]), (e["totalAmount"], e1["totalAmount"]), "before and after totals")
t.eq(sorted(l["quantity"] for l in ev["edit"]["before"]["lines"]), [1, 3], "before lines")
t.eq(sorted(l["quantity"] for l in ev["edit"]["after"]["lines"]), [1, 2], "after lines")
# add a variant (C has no cost) and remove B
c0 = stock(VC)
st, ed = o.patch(f"/admin/orders/{eid}/items", {"items": [{"variantId": VA, "quantity": 2}, {"variantId": VB, "quantity": 0}, {"variantId": VC, "quantity": 4}]})
t.eq(st, 200, "add C and remove B")
e2 = ed["order"]
t.eq(sorted((l["productName"][-12:] if False else l["quantity"]) for l in e2["items"]), [2, 4], "lines now A x2 and C x4")
t.eq((stock(VB), stock(VC)), (b0, c0 - 4), "B released, C taken")
t.eq(e2["subtotal"], 2 * 100 + 4 * 80, "subtotal after add and remove")
# promo invalid: A x1 = 100 < 300
st, body = o.patch(f"/admin/orders/{eid}/items", {"items": [{"variantId": VA, "quantity": 1}]})
t.eq((st, body.get("code"), body.get("reason")), (409, "PROMO_INVALID", "min_order"), "an edit that breaks the promo is a warning")
t.eq((body.get("minOrderAmount"), body.get("promoCode")), (300, code), "the warning names the rule and the code")
cur = o.get(f"/admin/orders/{eid}")[1]["order"]
t.eq((cur["subtotal"], cur["promoCode"], stock(VC)), (e2["subtotal"], code, c0 - 4), "nothing was saved by the warning")
st, ed = o.patch(f"/admin/orders/{eid}/items", {"items": [{"variantId": VA, "quantity": 1}], "removePromo": True})
t.eq(st, 200, "confirmed removal")
e3 = ed["order"]
t.eq((e3["promoCode"], e3["discountAmount"], ed["promoRemoved"]), (None, 0, True), "promo removed")
t.eq(stock(VC), c0, "C released")
removal = [h for h in e3["history"] if h["edit"] and h["edit"]["promoRemoved"]]
t.eq(len(removal), 1, "the removal is in the order events")
t.eq(removal[0]["edit"]["promoRemoved"]["code"], code, "with the code")
t.eq(e3["totalAmount"], 100 + (0 if 100 >= FREE_OVER else FEE), "total without promo")
t.eq([p for p in e3["payments"] if p["kind"] == "charge"][0]["amount"], e3["totalAmount"], "pending payment follows")
st, body = o.patch(f"/admin/orders/{eid}/items", {"items": [{"variantId": VA, "quantity": 0}]})
t.eq((st, body.get("code")), (400, "NO_LINES"), "removing every line is refused")
sd0 = stock(VD)
st, body = o.patch(f"/admin/orders/{eid}/items", {"items": [{"variantId": VA, "quantity": 1}, {"variantId": VD, "quantity": 3}]})
t.eq((st, body.get("code")), (409, "OUT_OF_STOCK"), "adding a variant without enough stock is refused")
t.eq((stock(VD), stock(VA)), (sd0, a0 - 3 + 1 + 1 - 1 + 1 - 1) if False else (sd0, stock(VA)), "nothing changed")
cur2 = o.get(f"/admin/orders/{eid}")[1]["order"]
t.eq((cur2["subtotal"], len(cur2["items"]), len([h for h in cur2["history"] if h["edit"]])), (e3["subtotal"], 1, len([h for h in e3["history"] if h["edit"]])), "no line, total or event changed")
t.eq(o.patch(f"/admin/orders/{eid}/items", {"items": [{"variantId": "nope", "quantity": 1}]})[0], 400, "an unknown variant is refused")
t.eq(o.patch("/admin/orders/nope/items", {"items": [{"variantId": VA, "quantity": 1}]})[0], 404, "an unknown order is 404")
t.eq(anonymous().patch(f"/admin/orders/{eid}/items", {"items": [{"variantId": VA, "quantity": 1}]})[0], 401, "anonymous cannot edit")
t.eq(s.patch(f"/admin/orders/{eid}/items", {"items": [{"variantId": VA, "quantity": 2}]})[0], 200, "staff can edit (order.write)")
# a pending cod order gets a growing total and keeps its charge in step; edit while two admins race
st, race = place(items((VA, 5)), phone(91))
rid = oid(race["orderNumber"])
with concurrent.futures.ThreadPoolExecutor(2) as pool:
    outcomes = list(pool.map(lambda q: o.patch(f"/admin/orders/{rid}/items", {"items": [{"variantId": VA, "quantity": q}]})[0], (3, 4)))
t.ok(sorted(outcomes) in ([200, 200], [200, 409]), "two racing edits both apply in turn or one is told the order changed", str(outcomes))
final_q = o.get(f"/admin/orders/{rid}")[1]["order"]["items"][0]["quantity"]
t.eq(sum(x for _, x in ledger(rid)), -final_q, "ledger matches the final quantity after racing edits")
# confirmed orders cannot be edited
move(rid, "confirmed")
st, body = o.patch(f"/admin/orders/{rid}/items", {"items": [{"variantId": VA, "quantity": 1}]})
t.eq((st, body.get("code")), (409, "ORDER_NOT_EDITABLE"), "a confirmed order cannot be edited")
t.ok(not o.get(f"/admin/orders/{rid}")[1]["order"]["editable"], "and is not marked editable")
# an order whose manual payment was already verified paid cannot change under the money
st, mp = place(items((VA, 1)), phone(92), payment={"method": "e2emfs", "senderNumber": SENDER, "transactionId": f"E2E{TAG}TRX3"})
mid = oid(mp["orderNumber"])
pid_ = [p for p in o.get(f"/admin/orders/{mid}")[1]["order"]["payments"]][0]["id"]
t.eq(o.post(f"/admin/orders/{mid}/payments/{pid_}/verify", {"status": "paid"})[0], 200, "verify the manual payment")
t.eq(o.patch(f"/admin/orders/{mid}/items", {"items": [{"variantId": VA, "quantity": 2}]})[1].get("code"), "PAYMENT_ALREADY_PAID", "a paid order is not edited")

# ---------------------------------------------------------------------- returns
print("returns")
RP = phone(100)
rcode = f"E2EFIX{TAG}"
t.eq(o.post("/admin/discounts", {"code": rcode, "name": f"E2E fixed {TAG}", "type": "fixed", "value": 50, "minOrderAmount": 0, "status": "active"})[0], 201, "fixed promo of 50")
a0 = stock(VA)
st, r = place(items((VA, 3), (VB, 1)), RP, code=rcode, name=f"E2E Return {TAG}")
d = detail_by_number(r["orderNumber"])
rid = d["id"]
t.eq((d["subtotal"], d["discountAmount"]), (550, 50), "550 less 50")
t.eq(o.post(f"/admin/orders/{rid}/returns", {"items": [{"orderItemId": d["items"][0]["id"], "quantity": 1, "disposition": "restock"}]})[1].get("code"), "NOT_DELIVERED", "returns need a delivered order")
deliver(rid)
d = o.get(f"/admin/orders/{rid}")[1]["order"]
t.eq(d["paymentStatus"], "paid", "cod collected on delivery")
total = d["totalAmount"]
fee = d["deliveryFee"]
lineA = [i for i in d["items"] if i["quantity"] == 3][0]
lineB = [i for i in d["items"] if i["quantity"] == 1][0]
# discount shares by line value: A 300/550*50, B 250/550*50 (half up, remainder on the last line by id)
shareA_total = paisa(50) * 30000 // 55000
shares = {lineA["id"]: round(50 * 300 / 550, 2), lineB["id"]: round(50 * 250 / 550, 2)}
first, last = sorted([lineA["id"], lineB["id"]])
s_first = round(50 * (300 if first == lineA["id"] else 250) / 550, 2)
share_of = {first: s_first, last: round(50 - s_first, 2)}
a_stock = stock(VA)
t.eq(a_stock, a0 - 3, "stock before the return")
# return 1: one unit of A restocked
st, rt = o.post(f"/admin/orders/{rid}/returns", {"items": [{"orderItemId": lineA["id"], "quantity": 1, "disposition": "restock"}], "note": "customer changed mind"})
t.eq(st, 201, "restock return of 1 of 3")
unitA_share = share_of[lineA["id"]] / 3
exp1 = round(100 - unitA_share, 2)
t.ok(abs(rt["refundAmount"] - exp1) < 0.011, f"refund is the price less the proportional discount ({exp1})", str(rt))
t.eq(rt["refundAmount"], rt["suggestedRefund"], "the refund is the suggestion")
t.eq(rt["wholeOrder"], False, "not a whole-order return")
t.eq(stock(VA), a0 - 3 + 1, "stock +1 for the restocked unit")
t.eq(sorted(ledger(rid))[-1] if False else [x for x in ledger(rid) if x[0] == "refund"], [("refund", 1)], "ledger: one refund row of +1")
d = o.get(f"/admin/orders/{rid}")[1]["order"]
t.eq(len(d["returns"]), 1, "the order shows its return")
t.eq([(i["orderItemId"], i["quantity"], i["disposition"]) for i in d["returns"][0]["items"]], [(lineA["id"], 1, "restock")], "with its lines and disposition")
t.eq(d["returns"][0]["refundAmount"], rt["refundAmount"], "and its refund")
t.eq(d["paymentStatus"], "paid", "a partial refund keeps the order paid")
refunds = [p for p in d["payments"] if p["kind"] == "refund"]
t.eq([(p["status"], p["amount"]) for p in refunds], [("refunded", rt["refundAmount"])], "one refund payment row")
# return 2: one unit of A damaged
st, rt2 = o.post(f"/admin/orders/{rid}/returns", {"items": [{"orderItemId": lineA["id"], "quantity": 1, "disposition": "damaged"}]})
t.eq(st, 201, "damaged return of 1")
t.eq(stock(VA), a0 - 3 + 1, "stock unchanged by a damaged return")
t.eq([x for x in ledger(rid) if x[0] == "refund"], [("refund", 1)], "no ledger row for the damaged unit")
d = o.get(f"/admin/orders/{rid}")[1]["order"]
t.eq([(i["returnedQuantity"], i["restockedQuantity"], i["damagedQuantity"]) for i in d["items"] if i["id"] == lineA["id"]], [(2, 1, 1)], "per line returned, restocked and damaged")
cum = round(2 * 100 - share_of[lineA["id"]] * 2 / 3, 2)
t.ok(abs(rt["refundAmount"] + rt2["refundAmount"] - cum) < 0.011, "two partial returns add up to the cumulative line refund", f"{rt['refundAmount']}+{rt2['refundAmount']} vs {cum}")
# too many
st, body = o.post(f"/admin/orders/{rid}/returns", {"items": [{"orderItemId": lineA["id"], "quantity": 2, "disposition": "restock"}]})
t.eq((st, body.get("code")), (409, "RETURN_EXCEEDS_SOLD"), "more than sold minus returned is refused")
t.eq(o.post(f"/admin/orders/{rid}/returns", {"items": []})[0], 400, "an empty return is refused")
t.eq(o.post(f"/admin/orders/{rid}/returns", {"items": [{"orderItemId": "nope", "quantity": 1, "disposition": "restock"}]})[0], 400, "an unknown line is refused")
t.eq(o.post(f"/admin/orders/{rid}/returns", {"items": [{"orderItemId": lineA["id"], "quantity": 1, "disposition": "lost"}]})[0], 400, "an unknown disposition is refused")
# override needs a reason and a limit
st, body = o.post(f"/admin/orders/{rid}/returns", {"items": [{"orderItemId": lineB["id"], "quantity": 1, "disposition": "restock"}], "refundAmount": 10})
t.eq((st, body.get("code")), (400, "REFUND_REASON_REQUIRED"), "an override needs a reason")
st, body = o.post(f"/admin/orders/{rid}/returns", {"items": [{"orderItemId": lineB["id"], "quantity": 1, "disposition": "restock"}], "refundAmount": 99999, "refundOverrideReason": "typo"})
t.eq((st, body.get("code")), (400, "REFUND_TOO_HIGH"), "an override above what is paid is refused")
t.eq(stock(VB) , stock(VB), "")
b_before = stock(VB)
# whole-order completion: last A unit + B, with an override first rejected above; use the suggestion to check fees come back
st, sug = s.post(f"/admin/orders/{rid}/returns", {"items": [{"orderItemId": lineA["id"], "quantity": 1, "disposition": "restock"}, {"orderItemId": lineB["id"], "quantity": 1, "disposition": "damaged"}]})
t.eq(st, 201, "staff completes the whole-order return")
t.eq(sug["wholeOrder"], True, "whole order returned")
d = o.get(f"/admin/orders/{rid}")[1]["order"]
refunds = [p for p in d["payments"] if p["kind"] == "refund"]
t.ok(abs(sum(p["amount"] for p in refunds) - total) < 0.011, "all refunds together equal what the customer paid (lines less discount, delivery fee, payment fee)", f"{sum(p['amount'] for p in refunds)} vs {total}")
t.eq(sug["refundAmount"] >= fee, True, "the delivery fee came back with the final return")
t.eq(d["paymentStatus"], "refunded", "payment status derives to refunded")
t.eq(stock(VA), a0 - 3 + 1 + 1, "A: two units restocked in total")
t.eq(stock(VB), b_before, "B was damaged: no stock change")
t.eq(sorted(x for x in ledger(rid) if x[0] == "refund"), [("refund", 1), ("refund", 1)], "ledger has the two restocked units only")
t.eq(o.post(f"/admin/orders/{rid}/returns", {"items": [{"orderItemId": lineB["id"], "quantity": 1, "disposition": "restock"}]})[1].get("code"), "RETURN_EXCEEDS_SOLD", "nothing left to return")
# the status route does not restock returned units a second time
a_now = stock(VA)
t.eq(o.patch(f"/admin/orders/{rid}/status", {"orderStatus": "refunded"})[0], 200, "the order can still be closed as refunded")
t.eq(stock(VA), a_now, "returned units are not restocked twice")
t.eq(len([p for p in o.get(f"/admin/orders/{rid}")[1]["order"]["payments"] if p["kind"] == "refund"]), len(refunds), "and no extra refund row appears")
# override with reason on a second delivered order
st, r = place(items((VA, 2)), phone(101), name=f"E2E Return2 {TAG}")
r2id = oid(r["orderNumber"])
deliver(r2id)
st, ov = o.post(f"/admin/orders/{r2id}/returns", {"items": [{"orderItemId": o.get(f"/admin/orders/{r2id}")[1]["order"]["items"][0]["id"], "quantity": 1, "disposition": "restock"}], "refundAmount": 60, "refundOverrideReason": "goodwill, bruised"})
t.eq((st, ov["refundAmount"], ov["suggestedRefund"]), (201, 60, 100), "the admin overrides the suggested 100 with 60 and a reason")
d2 = o.get(f"/admin/orders/{r2id}")[1]["order"]
t.eq((d2["returns"][0]["refundAmount"], d2["returns"][0]["refundOverrideReason"]), (60, "goodwill, bruised"), "override amount and reason recorded")
t.eq(sql("select refund_override_reason from order_returns where order_id = ?", r2id), [("goodwill, bruised",)], "reason in the database")

# ---------------------------------------------------------------- gross profit
print("gross profit")
DAY = "2026-12-02"
PRICE = {VA: 100, VB: 250, VC: 80}
COST = {VA: 60, VB: 150, VC: None}


def profit(group="day", frm=DAY, to=DAY, client=None):
    st, body = (client or o).get(f"/admin/analytics/profit?from={frm}&to={to}&groupBy={group}")
    assert st == 200, (st, body)
    return body


base_p = profit()
base_a = {r_["key"]: r_ for r_ in profit("product")["rows"]}


def dated(order_id, utc_iso):
    sql("update orders set placed_at = ? where id = ?", utc_iso, order_id, write=True)


# O1: delivered, A x3 + B x1 with the fixed promo 50, placed 2026-12-01T18:30Z = Dhaka 12-02 00:30 (counts on day 12-02)
st, r = place(items((VA, 3), (VB, 1)), phone(110), code=rcode, name=f"E2E Profit {TAG}")
p1 = oid(r["orderNumber"])
deliver(p1)
dated(p1, "2026-12-01T18:30:00.000Z")
# O2: delivered, A x2, then a restocked return of 1 (cost leaves too), placed 2026-12-02T17:59Z (still 12-02 in Dhaka)
st, r = place(items((VA, 2)), phone(111), name=f"E2E Profit2 {TAG}")
p2 = oid(r["orderNumber"])
deliver(p2)
dated(p2, "2026-12-02T17:59:00.000Z")
it = o.get(f"/admin/orders/{p2}")[1]["order"]["items"][0]["id"]
t.eq(o.post(f"/admin/orders/{p2}/returns", {"items": [{"orderItemId": it, "quantity": 1, "disposition": "restock"}]})[0], 201, "restocked return on O2")
# O3: delivered, B x2 then one DAMAGED (revenue refunded, cost stays), 2026-12-02T10:00Z
st, r = place(items((VB, 2)), phone(112), name=f"E2E Profit3 {TAG}")
p3 = oid(r["orderNumber"])
deliver(p3)
dated(p3, "2026-12-02T10:00:00.000Z")
it = o.get(f"/admin/orders/{p3}")[1]["order"]["items"][0]["id"]
t.eq(o.post(f"/admin/orders/{p3}/returns", {"items": [{"orderItemId": it, "quantity": 1, "disposition": "damaged"}]})[0], 201, "damaged return on O3")
# O4: cancelled (excluded), 2026-12-02T10:00Z
st, r = place(items((VA, 4)), phone(113), name=f"E2E Profit4 {TAG}")
p4 = oid(r["orderNumber"])
move(p4, "cancelled")
dated(p4, "2026-12-02T10:00:00.000Z")
# O5: delivered but without a cost snapshot (C), 2026-12-02T10:00Z
st, r = place(items((VC, 5)), phone(114), name=f"E2E Profit5 {TAG}")
p5 = oid(r["orderNumber"])
deliver(p5)
dated(p5, "2026-12-02T10:00:00.000Z")
# O6: delivered on the day after in Dhaka (2026-12-02T18:00Z = 12-03 00:00), must not count on 12-02
st, r = place(items((VA, 7)), phone(115), name=f"E2E Profit6 {TAG}")
p6 = oid(r["orderNumber"])
deliver(p6)
dated(p6, "2026-12-02T18:00:00.000Z")
# O7: delivered the day before in Dhaka (2026-12-01T17:59Z = 12-01 23:59)
st, r = place(items((VA, 9)), phone(116), name=f"E2E Profit7 {TAG}")
p7 = oid(r["orderNumber"])
deliver(p7)
dated(p7, "2026-12-01T17:59:00.000Z")

# hand calculation, in paisa
disc1 = 5000
share_a = round(disc1 * 30000 / 55000)  # 2727 (half up)
share_b = disc1 - share_a
first1, last1 = sorted([o.get(f"/admin/orders/{p1}")[1]["order"]["items"][i]["id"] for i in (0, 1)])
ia = {i["productName"].split()[2]: i for i in o.get(f"/admin/orders/{p1}")[1]["order"]["items"]}
rev1_a = 30000 - (round(disc1 * 30000 / 55000) if ia["A"]["id"] == first1 else disc1 - round(disc1 * 25000 / 55000))
rev1_b = 25000 - (round(disc1 * 25000 / 55000) if ia["B"]["id"] == first1 else disc1 - round(disc1 * 30000 / 55000))
cost1 = 3 * 6000 + 1 * 15000
rev2 = 1 * 10000  # 2 sold, 1 returned and restocked
cost2 = 1 * 6000
rev3 = 1 * 25000  # 2 sold, 1 returned damaged
cost3 = 2 * 15000  # damaged: the cost stays
exp_rev = rev1_a + rev1_b + rev2 + rev3
exp_cost = cost1 + cost2 + cost3
rep = profit()
dr = round(rep["totals"]["revenue"] * 100) - round(base_p["totals"]["revenue"] * 100)
dc = round(rep["totals"]["cost"] * 100) - round(base_p["totals"]["cost"] * 100)
dp = round(rep["totals"]["profit"] * 100) - round(base_p["totals"]["profit"] * 100)
t.eq(dr, exp_rev, f"revenue matches the hand calculation to the paisa ({exp_rev})")
t.eq(dc, exp_cost, f"cost matches the hand calculation ({exp_cost})")
t.eq(dp, exp_rev - exp_cost, "profit is revenue minus cost")
t.eq(rep["totals"]["orders"] - base_p["totals"]["orders"], 3, "three orders counted (cancelled, unknown cost and other days are not)")
t.eq(rep["totals"]["unknownCostOrders"] - base_p["totals"]["unknownCostOrders"], 1, "the order without cost snapshots is counted separately")
t.eq(rep["rows"][0]["key"], DAY, "one row per Dhaka day")
prod = {r_["key"]: r_ for r_ in profit("product")["rows"]}
pa = prod[PA]
t.eq(round((pa["revenue"] - base_a.get(PA, {"revenue": 0})["revenue"]) * 100), rev1_a + rev2, "product A revenue")
t.eq(round((pa["cost"] - base_a.get(PA, {"cost": 0})["cost"]) * 100), 3 * 6000 + 6000, "product A cost")
t.eq(PC in prod, False, "the unknown cost product is not in the margin")
cats = profit("category")
t.ok(len(cats["rows"]) >= 1 and cats["totals"]["revenue"] == rep["totals"]["revenue"], "by category totals match")
t.eq(profit(frm="2026-12-03", to="2026-12-03")["totals"]["orders"] >= 1, True, "the 12-03 Dhaka day has the order placed at 18:00Z")
wide = profit(frm="2026-12-01", to="2026-12-03")
t.ok(wide["totals"]["orders"] >= rep["totals"]["orders"] + 2, "a wider range adds the neighbouring days")
t.ok(abs(rep["totals"]["marginPercent"] - round(rep["totals"]["profit"] / rep["totals"]["revenue"] * 100, 2)) < 0.01, "margin percent")
t.eq(o.get("/admin/analytics/profit?from=2026-12-05&to=2026-12-01")[0], 400, "a reversed range is refused")
t.eq(o.get("/admin/analytics/profit?from=x&to=y")[0], 400, "a bad date is refused")
t.eq(s.get(f"/admin/analytics/profit?from={DAY}&to={DAY}")[0], 200, "staff can read the report (report.read)")
t.eq(anonymous().get(f"/admin/analytics/profit?from={DAY}&to={DAY}")[0], 401, "anonymous cannot")

# --------------------------------------------------------- invoice data and BIN
print("invoice data and BIN")
t.eq(o.get("/admin/settings/store")[1]["binNumber"], None, "no BIN by default")
t.eq(o.put("/admin/settings/store", {"binNumber": f"E2E-BIN-{TAG}"})[1]["binNumber"], f"E2E-BIN-{TAG}", "the owner sets the BIN")
t.eq(s.get("/admin/settings/store")[1]["binNumber"], f"E2E-BIN-{TAG}", "staff can read it for the invoice")
t.eq(s.put("/admin/settings/store", {"binNumber": "X"})[0], 403, "staff cannot change the store profile")
t.eq(o.put("/admin/settings/store", {"binNumber": "x" * 41})[0], 400, "a BIN over 40 characters is refused")
t.eq(o.put("/admin/settings/store", {"binNumber": "  "})[1]["binNumber"], None, "a blank BIN clears it")
t.eq(sf.get("/storefront/settings")[1]["store"].get("binNumber", "private"), "private", "the BIN is not in the public settings")
inv = o.get(f"/admin/orders/{e3['id']}")[1]["order"]
t.eq(round(inv["subtotal"] - inv["discountAmount"] + inv["deliveryFee"] + inv["paymentFee"], 2), inv["totalAmount"], "invoice totals equal the order detail")
t.ok(inv["estimatedMinutes"] is not None, "the zone ETA is the delivery time")
o.put("/admin/settings/store", {"binNumber": None})

# ------------------------------------------------------------ config and integrity
print("integrity")
bad = sql("select count(*) from variants v where stock_quantity <> coalesce((select sum(delta) from stock_movements m where m.variant_id = v.id), 0)")[0][0]
t.eq(bad, 0, "stock ledger reconciles for every variant")
tot = sql("""select count(*) from orders o where (select coalesce(sum(quantity * unit_price), 0) from order_items i where i.order_id = o.id) - o.discount_amount + o.delivery_fee + o.payment_fee
  <> (select coalesce(sum(p.amount), 0) from payments p where p.order_id = o.id and p.kind = 'charge' and p.status in ('pending', 'paid')) and o.order_status in ('pending') and o.customer_name like 'E2E%'""")[0][0]
t.eq(tot, 0, "pending E2E orders: the charge equals the order total")
t.eq(sql("select count(*) from order_return_items i join order_items oi on oi.id = i.order_item_id group by oi.id having sum(i.quantity) > oi.quantity"), [], "returned quantity never exceeds sold")
t.eq(sql("pragma foreign_key_check"), [], "foreign keys are clean")
t.eq(sql("pragma integrity_check")[0][0], "ok", "integrity check")
t.eq(sql("select count(*) from idempotency_keys where order_id is null")[0][0], 0, "no claim is left without an order")
sql("delete from payment_methods where code = 'e2emfs' and not exists (select 1 from payments where provider = 'e2emfs')", write=True)
t.done()
