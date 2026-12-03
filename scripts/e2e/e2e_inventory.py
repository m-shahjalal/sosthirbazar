"""Inventory adjustments end to end against wrangler dev (port 4300): required reason, sign rules per reason,
counts, atomic bulk, barcode lookup, per variant low stock thresholds and facet counts, history with actor,
parallel adjustments, staff permissions. Test rows are named E2E; run e2e_cleanup.py afterwards."""
import concurrent.futures
import uuid

from e2e_auth import Checks, adjust, anonymous, owner, staff

t = Checks("inventory")
o, s, anon = owner(), staff(), anonymous()
TAG = uuid.uuid4().hex[:6].upper()
NAME = f"E2E Inv {TAG}"


def variant_body(label, stock, threshold=None, barcode=None, **extra):
    body = {"sku": f"E2E-INV-{TAG}-{label}", "price": 100, "unitId": "unit-piece", "unitQuantity": 1, "stockQuantity": stock, "barcode": barcode, **extra}
    if threshold is not None:
        body["lowStockThreshold"] = threshold
    return body


def product(label, stock, threshold=None, barcode=None, **extra):
    status, body = o.post("/admin/products", {"name": f"{NAME} {label}", "variants": [variant_body(label, stock, threshold, barcode, **extra)]})
    assert status == 201, (status, body)
    detail = o.get(f"/admin/products/{body['id']}")[1]["product"]
    return body["id"], detail["variants"][0]["id"]


def on_hand(pid):
    return o.get(f"/admin/products/{pid}")[1]["product"]["variants"][0]["stockQuantity"]


def ledger(pid):
    return o.get(f"/admin/products/{pid}/stock-movements?pageSize=100")[1]["movements"]


before = o.get("/admin/inventory?pageSize=10")[1]
base_low, base_out = before["summary"]["low"], before["summary"]["out"]

print("setup")
pa, va = product("A", 20, 10, f"BC-{TAG}-A")
pb, vb = product("B", 10, 10, f"BC-{TAG}-B")
pc, vc = product("C", 3, 3, f"BC-{TAG}-C")
pd, vd = product("D", 0, 10, f"BC-{TAG}-D")
pe, ve = product("E", 5, 3, f"BC-{TAG}-E")
pf, vf = product("F", 4, 10, f"BC-{TAG}-F", continueSelling=True)
t.eq(o.get(f"/admin/products/{pa}")[1]["product"]["variants"][0]["lowStockThreshold"], 10, "threshold is returned on the variant")
bad = variant_body("X", 1)
bad["lowStockThreshold"] = -1
t.eq(o.post("/admin/products", {"name": f"{NAME} bad", "variants": [bad]})[0], 400, "negative threshold is 400")
s_, b = o.post("/admin/products", {"name": f"{NAME} default", "variants": [variant_body("DEF", 50)]})
t.eq(o.get(f"/admin/products/{b['id']}")[1]["product"]["variants"][0]["lowStockThreshold"], 10, "a new variant gets threshold 10")

print("reason is required and sign rules per reason")
t.eq(adjust(o, None, [(va, 1)])[0], 400, "no reason is 400")
t.eq(adjust(o, "", [(va, 1)])[0], 400, "empty reason is 400")
t.eq(adjust(o, "order", [(va, -1)])[0], 400, "an order reason cannot be entered by hand")
t.eq(adjust(o, "cancel", [(va, 1)])[0], 400, "cancel is not a manual reason")
t.eq(adjust(o, "refund", [(va, 1)])[0], 400, "refund is not a manual reason")
s_, b = adjust(o, "received", [(va, -3)])
t.eq((s_, b.get("code")), (400, "REASON_SIGN"), "received with a negative number")
t.eq(adjust(o, "damaged", [(va, 3)])[1].get("code"), "REASON_SIGN", "damaged with a positive number")
t.eq(adjust(o, "expired", [(va, 3)])[1].get("code"), "REASON_SIGN", "expired with a positive number")
t.eq(adjust(o, "correction", [(va, 0)])[0], 400, "a change of 0 is 400")
t.eq(adjust(o, "received", [(va, ("counted", 5))])[1].get("code"), "COUNTED_NEEDS_COUNT", "counted only with the reason count")
t.eq(adjust(o, "count", [(va, 5)])[0], 400, "a plain change with the reason count is 400")
t.eq(o.post("/admin/inventory/adjustments", {"reason": "count", "items": [{"variantId": va, "delta": 1, "counted": 5}]})[0], 400, "delta and counted together is 400")
t.eq(o.post("/admin/inventory/adjustments", {"reason": "count", "items": [{"variantId": va}]})[0], 400, "an item without change or count is 400")
t.eq(adjust(o, "count", [(va, ("counted", -1))])[0], 400, "a negative count is 400")
t.eq(adjust(o, "received", [(va, 1), (va, 2)])[1].get("code"), "DUPLICATE_VARIANT", "the same variant twice is 400")
t.eq(o.post("/admin/inventory/adjustments", {"reason": "received", "items": []})[0], 400, "no items is 400")
t.eq(adjust(o, "received", [(f"fake-{i}", 1) for i in range(201)])[0], 400, "more than 200 items is 400")
t.eq(adjust(o, "received", [(va, 1)], note="x" * 501)[0], 400, "a note over 500 characters is 400")
t.eq(adjust(o, "received", [("no-such-variant", 1)])[0], 404, "an unknown variant is 404")
t.eq(on_hand(pa), 20, "none of the refused requests changed stock")
t.eq(len(ledger(pa)), 1, "or wrote a movement")

print("single adjustments")
s_, b = adjust(o, "received", [(va, 20)], note="Supplier X")
t.eq((s_, b["items"][0]["onHand"]), (200, 40), "received +20 with a note")
mv = ledger(pa)[0]
t.eq((mv["delta"], mv["reason"], mv["note"]), (20, "received", "Supplier X"), "ledger has the reason, delta and note")
t.ok(mv["actorName"], "ledger has the acting user")
t.eq(ledger(pa)[-1]["actorName"], None, "the opening balance has no actor")
t.eq(adjust(o, "damaged", [(va, -2)])[0], 200, "damaged -2")
t.eq(on_hand(pa), 38, "on hand follows")
s_, b = adjust(o, "count", [(va, ("counted", 12))])
t.eq((s_, b["items"][0]["onHand"], b["items"][0]["delta"]), (200, 12, -26), "a count of 12 with 38 on hand is a -26 movement")
t.eq(ledger(pa)[0]["delta"], -26, "the count stored only the difference")
n = len(ledger(pa))
t.eq(adjust(o, "count", [(va, ("counted", 12))])[0], 200, "a count equal to on hand is accepted")
t.eq(len(ledger(pa)), n, "and writes no movement")
s_, b = adjust(o, "correction", [(va, -13)])
t.eq((s_, b.get("code"), b.get("shortages")), (409, "STOCK_BELOW_ZERO", [{"variantId": va, "onHand": 12}]), "below zero is 409 and lists the quantity available")
t.eq(on_hand(pa), 12, "stock is unchanged after a refusal")
t.eq(adjust(o, "damaged", [(va, -12)])[0], 200, "down to exactly zero is fine")
t.eq(adjust(o, "received", [(va, 12)])[0], 200, "put back")
t.eq(adjust(o, "correction", [(vf, -10)])[0], 200, "a continue-selling variant may go negative")
t.eq(on_hand(pf), -6, "to -6")
t.eq(adjust(o, "correction", [(vf, 10)])[0], 200, "and back")

print("atomic bulk")
snap = {p: on_hand(p) for p in (pa, pb, pc, pd, pe)}
led = {p: len(ledger(p)) for p in snap}
s_, b = adjust(o, "correction", [(va, 5), (vb, 5), (vc, -4), (vd, 5), (ve, 5)], note="bulk")
t.eq((s_, b.get("code")), (409, "STOCK_BELOW_ZERO"), "one bad row (C would be -1) refuses the whole save")
t.eq(b.get("shortages"), [{"variantId": vc, "onHand": 3}], "only the bad row is listed")
t.eq({p: on_hand(p) for p in snap}, snap, "no stock changed")
t.eq({p: len(ledger(p)) for p in snap}, led, "no ledger row was written")
s_, b = adjust(o, "correction", [(va, 5), (vb, 5), ("no-such-variant", 5)])
t.eq(s_, 404, "an unknown variant refuses the whole save")
t.eq({p: on_hand(p) for p in snap}, snap, "nothing applied before the unknown one")
s_, b = adjust(o, "correction", [(va, 5), (vb, 5), (vc, -3), (vd, 5), (ve, -5)], note="bulk")
t.eq(s_, 200, f"five variants in one save ({b})")
t.eq([on_hand(p) for p in (pa, pb, pc, pd, pe)], [snap[pa] + 5, 15, 0, 5, 0], "all five applied")
t.eq([len(ledger(p)) - led[p] for p in snap], [1] * 5, "one ledger row each")
t.eq({ledger(p)[0]["note"] for p in snap}, {"bulk"}, "with the shared note")
t.eq({ledger(p)[0]["reason"] for p in snap}, {"correction"}, "and the shared reason")
s_, b = adjust(o, "count", [(va, ("counted", 20)), (vb, ("counted", 10)), (vc, ("counted", 3)), (vd, ("counted", 0)), (ve, ("counted", 5))])
t.eq(s_, 200, "bulk count back to the starting numbers")
t.eq([on_hand(p) for p in (pa, pb, pc, pd, pe)], [20, 10, 3, 0, 5], "counts applied exactly")

print("barcode lookup")
s_, b = o.get(f"/admin/inventory/lookup?barcode=BC-{TAG}-B")
t.eq((s_, b["row"]["variantId"], b["row"]["onHand"], b["row"]["level"]), (200, vb, 10, "low"), "found with on hand and level")
t.eq(o.get(f"/admin/inventory/lookup?barcode=bc-{TAG.lower()}-b")[1]["row"]["variantId"], vb, "case does not matter")
t.eq(o.get(f"/admin/inventory/lookup?barcode=%20BC-{TAG}-B%20")[1]["row"]["variantId"], vb, "surrounding spaces are trimmed")
s_, b = o.get(f"/admin/inventory/lookup?barcode=NOPE-{TAG}")
t.eq((s_, b.get("code")), (404, "BARCODE_NOT_FOUND"), "unknown barcode is 404 with a code")
t.eq(o.get("/admin/inventory/lookup?barcode=")[0], 400, "an empty barcode is 400")
t.eq(o.get(f"/admin/inventory?q=BC-{TAG}-C")[1]["total"], 1, "the barcode is searchable in q")

print("low stock levels and counts")
q = f"/admin/inventory?pageSize=100&q={NAME.replace(' ', '%20')}"
body = o.get(q)[1]
levels = {r["variantId"]: r["level"] for r in body["rows"]}
t.eq([levels[v] for v in (va, vb, vc, vd, ve, vf)], ["in", "low", "low", "out", "in", "low"], "levels use each variant's own threshold")
t.eq(body["facets"]["level"], {"in": 3, "low": 3, "out": 1}, "facet counts (A, E and the default variant in; B, C, F low; D out)")
t.eq({r["variantId"] for r in o.get(q + "&level=low")[1]["rows"]}, {vb, vc, vf}, "the low filter returns exactly the variants at or below their threshold")
t.eq({r["variantId"] for r in o.get(q + "&level=out")[1]["rows"]}, {vd}, "the out filter")
t.eq({r["variantId"] for r in o.get(q + "&level=low,out")[1]["rows"]}, {vb, vc, vd, vf}, "low and out together")
t.eq(adjust(o, "damaged", [(ve, -2)])[0], 200, "E (threshold 3) goes from 5 to 3")
t.eq(o.get(q + "&level=low")[1]["facets"]["level"]["low"], 4, "and is low now")
t.eq({r["variantId"] for r in o.get(q + "&level=low")[1]["rows"]}, {vb, vc, ve, vf}, "the filter follows")
summary = o.get("/admin/inventory?pageSize=10")[1]["summary"]
t.eq((summary["low"] - base_low, summary["out"] - base_out), (4, 1), "summary counts variants low and out")
nq = NAME.replace(" ", "%20")
products = o.get(f"/admin/products?q={nq}&pageSize=100&level=low")[1]
t.eq({p["id"] for p in products["products"]}, {pb, pc, pe, pf}, "the products list low filter uses the thresholds too")
t.eq({p["id"] for p in o.get(f"/admin/products?q={nq}&pageSize=100&level=out")[1]["products"]}, {pd}, "the products list out filter")
rows = o.get(q + "&sort=onHand.asc")[1]["rows"]
t.eq([r["onHand"] for r in rows], sorted(r["onHand"] for r in rows), "sort by on hand")
t.eq(o.get("/admin/analytics/dashboard")[0] in (200, 404), True, "dashboard still answers")

print("threshold edit through the product")
cur = o.get(f"/admin/products/{pe}")[1]["product"]
v = cur["variants"][0]
put = {"name": cur["name"], "options": [], "attributes": [], "variants": [{"id": v["id"], "sku": v["sku"], "barcode": v["barcode"], "price": v["price"], "unitId": v["unitId"], "unitQuantity": v["unitQuantity"], "continueSelling": False, "approximateWeight": False, "imageId": None, "status": "active", "optionValues": [], "lowStockThreshold": 1}]}
t.eq(o.put(f"/admin/products/{pe}", put)[0], 200, "threshold of E set to 1")
t.eq(o.get(f"/admin/inventory/lookup?barcode=BC-{TAG}-E")[1]["row"]["level"], "in", "3 on hand with threshold 1 is in stock")
put["variants"][0].pop("lowStockThreshold")
t.eq(o.put(f"/admin/products/{pe}", put)[0], 200, "saving without a threshold")
after = o.get(f"/admin/products/{pe}")[1]["product"]["variants"][0]
t.eq((after["lowStockThreshold"], after["stockQuantity"]), (1, 3), "keeps the stored threshold and the stock")

print("history")
hist = o.get(f"/admin/products/{pa}/stock-movements?pageSize=100")[1]["movements"]
t.ok(all("actorName" in m for m in hist), "movements carry actorName")
t.ok(any(m["reason"] == "count" for m in hist), "the count is in the history")

print("parallel adjustments")
t.eq(adjust(o, "correction", [(vb, -5)])[0], 200, "B at 5")
def take(_):
    return adjust(o, "damaged", [(vb, -3)])[0]
with concurrent.futures.ThreadPoolExecutor(2) as ex:
    codes = sorted(ex.map(take, range(2)))
t.eq(codes, [200, 409], "two parallel -3 on 5 units: one wins, one is refused")
t.eq(on_hand(pb), 2, "stock is 2, not negative")
def add(_):
    return adjust(o, "received", [(vb, 1)])[0]
with concurrent.futures.ThreadPoolExecutor(4) as ex:
    codes = list(ex.map(add, range(4)))
t.eq((codes, on_hand(pb)), ([200] * 4, 6), "four parallel +1 all add up")

print("staff and permissions")
t.eq(s.get("/admin/inventory?pageSize=10")[0], 200, "staff reads the inventory")
t.eq(s.get(f"/admin/inventory/lookup?barcode=BC-{TAG}-A")[0], 200, "staff scans a barcode")
t.eq(adjust(s, "received", [(va, 1)], note="by staff")[0], 200, "staff adjusts stock")
t.eq((ledger(pa)[0]["actorName"], ledger(pa)[0]["note"]), ("E2E Staff", "by staff"), "the staff user is the actor")
t.eq(adjust(s, "count", [(va, ("counted", 20))])[0], 200, "staff counts")
t.eq(anon.get("/admin/inventory")[0], 401, "anonymous cannot read the inventory")
t.eq(anon.post("/admin/inventory/adjustments", {"reason": "received", "items": [{"variantId": va, "delta": 1}]})[0], 401, "anonymous cannot adjust")
t.eq(anon.get(f"/admin/inventory/lookup?barcode=BC-{TAG}-A")[0], 401, "anonymous cannot look up")
t.eq(o.patch(f"/admin/variants/{va}/stock", {"delta": 1, "reason": "received"})[0] in (404, 405), True, "the old PATCH stock route is gone")

print("reconciliation")
t.eq(o.get("/admin/stock/reconciliation")[1]["mismatches"], [], "ledger matches stock for every variant")
print("tag", TAG)
t.done()
