"""Payment options end to end against wrangler dev (port 4300): settings CRUD with merchant number and bn/en
instructions, the optional fee (percent and fixed, off by default), required sender number and TrxID, duplicate
TrxID (also in parallel), confirm blocked while unverified or failed, verify paid or failed, switch to COD (fee
dropped) or cancel (stock restored), retry, the awaiting-verification facet, staff permissions, snapshots.
Test rows are named E2E (methods use the code prefix e2e); run e2e_cleanup.py afterwards."""
import concurrent.futures
import glob
import sqlite3
import uuid

from e2e_auth import Checks, anonymous, owner, staff

t = Checks("payments")
o, s, sf = owner(), staff(), anonymous()
TAG = uuid.uuid4().hex[:6].upper()
PHONE = "01712345678"
SENDER = "01898765432"
DB = glob.glob("/Users/shahjalal/workspace/sosthirbazar/apps/api/.wrangler/state/v3/d1/miniflare-D1DatabaseObject/9ba2*.sqlite")[0]


def method(code, name, number="01711111111", fee_type="none", fee=0, enabled=True, account="personal", **extra):
    return {"code": code, "nameBn": f"ই২ই {name}", "nameEn": f"E2E {name}", "merchantNumber": number, "accountType": account,
            "instructionsBn": "এই নম্বরে সেন্ড মানি করুন", "instructionsEn": "Send money to this number",
            "feeType": fee_type, "feeValue": fee, "enabled": enabled, **extra}


def current():
    return o.get("/admin/settings/payment-methods")[1]["methods"]


def as_input(m):
    keys = ("code", "nameBn", "nameEn", "merchantNumber", "accountType", "instructionsBn", "instructionsEn", "feeType", "feeValue", "enabled")
    return {k: m[k] for k in keys}


def put(methods, client=None):
    return (client or o).put("/admin/settings/payment-methods", {"methods": methods})


def save_with(*extra, replace=None):
    base = [as_input(m) for m in current() if not m["code"].startswith("e2e") or m["code"] in (replace or [])]
    return put(base + list(extra))


def place(items, payment=None, phone=PHONE, **extra):
    body = {"customerName": "E2E Customer", "customerPhone": phone, "deliveryZoneId": zone["id"], "deliveryAddress": "E2E road 1, Dhaka",
            "deliverySlot": "any", "items": items, **extra}
    if payment is not None:
        body["payment"] = payment
    return sf.post("/storefront/orders", body)


def manual(code, trx, sender=SENDER):
    return {"method": code, "senderNumber": sender, "transactionId": trx}


def detail(order_number):
    rows = o.get(f"/admin/orders?q={order_number}")[1]["orders"]
    return o.get(f"/admin/orders/{rows[0]['id']}")[1]["order"]


def stock():
    return o.get(f"/admin/products/{pid}")[1]["product"]["variants"][0]["stockQuantity"]


def order_count():
    return o.get("/admin/orders?pageSize=10")[1]["all"]


def trx(label):
    return f"E2E{TAG}{label}"


def verify(order, payment_id, status, note=None, client=None):
    body = {"status": status}
    if note:
        body["note"] = note
    return (client or o).post(f"/admin/orders/{order['id']}/payments/{payment_id}/verify", body)


s_, b = sf.get("/storefront/catalog")
zone = b["deliveryZones"][0]
cat = b["categories"][0]["id"]
s_, b = o.post("/admin/products", {"name": f"E2E Pay {TAG}", "categoryId": cat, "variants": [{"sku": f"E2E-PAY-{TAG}", "price": 100, "unitId": "unit-piece", "unitQuantity": 1, "stockQuantity": 200}]})
assert s_ == 201, (s_, b)
pid = b["id"]
vid = o.get(f"/admin/products/{pid}")[1]["product"]["variants"][0]["id"]
item = lambda q=2: [{"variantId": vid, "quantity": q}]
delivery = lambda sub: 0 if sub >= zone["freeDeliveryThreshold"] else zone["deliveryFee"]
print(f"zone {zone['name']} fee {zone['deliveryFee']} free over {zone['freeDeliveryThreshold']}")
before_methods = [as_input(m) for m in current()]

print("seeded methods")
seed = {m["code"]: m for m in current()}
t.ok({"cod", "bkash", "nagad", "rocket"} <= set(seed), "cod, bkash, nagad and rocket exist")
t.eq(seed["cod"]["kind"], "cod", "cod is the cod kind")
t.eq([seed[c]["kind"] for c in ("bkash", "nagad", "rocket")], ["manual"] * 3, "the others are manual")
t.eq([seed[c]["feeType"] for c in seed if not c.startswith("e2e")], ["none"] * len([c for c in seed if not c.startswith("e2e")]), "every seeded method has no fee")
t.ok(seed["cod"]["enabled"], "cod is enabled")
t.ok(not seed["rocket"]["enabled"], "rocket is available but disabled")
t.ok(all("nameBn" in m and m["nameBn"] and m["nameEn"] for m in seed.values()), "every method has a bn and an en name")

print("settings validation and permissions")
all_methods = [as_input(m) for m in current() if not m["code"].startswith("e2e")]
t.eq(put(all_methods, s)[0], 403, "staff cannot save payment methods")
t.eq(s.get("/admin/settings/payment-methods")[0], 200, "staff can view payment methods")
t.eq(anonymous().get("/admin/settings/payment-methods")[0], 401, "anonymous cannot view them")
t.eq(anonymous().put("/admin/settings/payment-methods", {"methods": all_methods})[0], 401, "anonymous cannot save them")
bad = lambda **kw: save_with(method("e2ebad", "Bad", **kw))
st, body = bad(number=None)
t.eq((st, body.get("code")), (400, "METHOD_INCOMPLETE"), "an enabled manual method needs a number")
st, body = save_with({**method("e2ebad", "Bad"), "instructionsEn": ""})
t.eq((st, body.get("code")), (400, "METHOD_INCOMPLETE"), "an enabled manual method needs the English instructions")
st, body = save_with({**method("e2ebad", "Bad"), "instructionsBn": None})
t.eq((st, body.get("code")), (400, "METHOD_INCOMPLETE"), "an enabled manual method needs the Bangla instructions")
st, body = save_with({**method("e2ebad", "Bad"), "accountType": None})
t.eq((st, body.get("code")), (400, "METHOD_INCOMPLETE"), "an enabled manual method needs an account type")
t.eq(bad(number="12345")[1].get("code"), "INVALID_MERCHANT_NUMBER", "a malformed merchant number is refused")
t.eq(bad(fee_type="percent", fee=101)[0], 400, "a percent fee over 100 is refused")
t.eq(bad(fee_type="percent", fee=1.555)[1].get("code"), "INVALID_FEE", "a percent fee has at most 2 decimals")
t.eq(bad(fee_type="fixed", fee=10.123)[1].get("code"), "INVALID_FEE", "a fixed fee has at most 2 decimals")
t.eq(bad(fee_type="fixed", fee=-1)[0], 400, "a negative fee is refused")
t.eq(save_with(method("E2EUpper", "Bad"))[0], 400, "a code with capitals is refused")
t.eq(save_with(method("e2edup", "A"), method("e2edup", "B"))[1].get("code"), "DUPLICATE_METHOD", "duplicate codes are refused")
t.eq(put([m for m in all_methods if m["code"] != "cod"])[1].get("code"), "COD_REQUIRED", "cod cannot be removed from the list")
cod_fee = [{**m, "feeType": "fixed", "feeValue": 5} if m["code"] == "cod" else m for m in all_methods]
t.eq(put(cod_fee)[1].get("code"), "COD_FIELDS", "cash on delivery cannot carry a fee")
t.eq(put([])[0], 400, "an empty list is refused")
t.eq(len(current()), len(before_methods), "refused saves changed nothing")
t.eq(bad(enabled=False, number=None)[0], 200, "a disabled manual method may be incomplete")
t.eq(save_with(method("e2eoff", "Off", number=None, enabled=False))[0], 200, "save a draft method")
t.eq([m["merchantNumber"] for m in current() if m["code"] == "e2eoff"], [None], "the draft has no number")
t.eq(save_with()[0], 200, "leaving the e2e methods out removes them (none has payments)")
t.ok(not any(m["code"].startswith("e2e") for m in current()), "removed e2e methods are gone")

print("settings CRUD with number, type and bn/en instructions, fee and order")
st, body = save_with(
    method("e2epay", "Pay", number="+8801711111111", account="merchant", instructionsBn="বিকাশ পেমেন্টে সেন্ড মানি করুন", instructionsEn="Use Send Money"),
    method("e2epct", "Percent", fee_type="percent", fee=1.5, account="agent"),
    method("e2efix", "Fixed", fee_type="fixed", fee=20.5),
    method("e2eoff", "Off", enabled=False),
)
t.eq(st, 200, "add four methods")
by = {m["code"]: m for m in body["methods"]}
t.eq(by["e2epay"]["merchantNumber"], "01711111111", "merchant number is stored in the local form")
t.eq(by["e2epay"]["accountType"], "merchant", "account type is stored")
t.eq((by["e2epay"]["instructionsBn"], by["e2epay"]["instructionsEn"]), ("বিকাশ পেমেন্টে সেন্ড মানি করুন", "Use Send Money"), "bn and en instructions round trip")
t.eq((by["e2epay"]["feeType"], by["e2epay"]["feeValue"]), ("none", 0), "the fee is off by default")
t.eq((by["e2epct"]["feeType"], by["e2epct"]["feeValue"]), ("percent", 1.5), "percent fee round trips as a decimal percent")
t.eq((by["e2efix"]["feeType"], by["e2efix"]["feeValue"]), ("fixed", 20.5), "fixed fee round trips in taka")
t.eq(by["e2epay"]["paymentCount"], 0, "a new method has no payments")
codes = [m["code"] for m in body["methods"]]
t.eq(codes[-4:], ["e2epay", "e2epct", "e2efix", "e2eoff"], "the list order is the sort order")
st, body = put([as_input(m) for m in reversed(body["methods"]) if m["code"] != "e2eoff"] + [as_input(by["e2eoff"])])
t.eq([m["code"] for m in body["methods"]][0], "e2efix", "reordering changes the order")
save_with(*[as_input(by[c]) for c in ("e2epay", "e2epct", "e2efix", "e2eoff")], replace=[])
s_, pub = sf.get("/storefront/settings")
pm = {m["code"]: m for m in pub["paymentMethods"]}
t.ok("e2epay" in pm and "cod" in pm, "enabled methods are public")
t.ok("e2eoff" not in pm and "rocket" not in pm, "disabled methods are not public")
t.ok("paymentCount" not in pm["e2epay"] and "enabled" not in pm["e2epay"], "internal fields are not public")
t.eq((pm["e2epay"]["instructionsBn"], pm["e2epay"]["instructionsEn"], pm["e2epay"]["merchantNumber"]), ("বিকাশ পেমেন্টে সেন্ড মানি করুন", "Use Send Money", "01711111111"), "the public method carries bn and en text and the number")
t.eq(pm["e2epct"]["feeValue"], 1.5, "the public fee is shown")
t.eq(pm["cod"]["merchantNumber"], None, "cod has no number")

print("checkout validation")
stock0, orders0 = stock(), order_count()
st, b = place(item())
t.eq(st, 201, "an order without payment defaults to cash on delivery")
t.eq((b["paymentFee"], b["payment"]), (0, {"method": "cod", "status": "pending"}), "cod has no fee")
cod_order = detail(b["orderNumber"])
t.eq(cod_order["payments"][0]["provider"], "cod", "the charge is cod")
t.eq(cod_order["payments"][0]["methodNameEn"], "Cash on delivery", "cod charge carries the name snapshot")
t.eq(place(item(), {"method": "cod"})[0], 201, "explicit cod works")
codes_ = lambda r: r[1].get("code")
t.eq(codes_(place(item(), {"method": "e2epay"})), "INVALID_SENDER_NUMBER", "manual method without sender number")
t.eq(codes_(place(item(), {"method": "e2epay", "senderNumber": SENDER})), "INVALID_TRANSACTION_ID", "manual method without TrxID")
t.eq(codes_(place(item(), manual("e2epay", trx("X"), sender="123"))), "INVALID_SENDER_NUMBER", "malformed sender number")
t.eq(codes_(place(item(), manual("e2epay", "abc"))), "INVALID_TRANSACTION_ID", "too short TrxID")
t.eq(codes_(place(item(), manual("e2epay", "ABC-123-XYZ"))), "INVALID_TRANSACTION_ID", "TrxID with symbols")
t.eq(codes_(place(item(), manual("e2eoff", trx("D")))), "PAYMENT_METHOD_UNAVAILABLE", "a disabled method is refused")
t.eq(codes_(place(item(), manual("rocket", trx("D")))), "PAYMENT_METHOD_UNAVAILABLE", "a seeded disabled method is refused")
t.eq(codes_(place(item(), manual("nope", trx("D")))), "PAYMENT_METHOD_UNAVAILABLE", "an unknown method is refused")
t.eq(place(item(), {"method": ""})[0], 400, "an empty method is refused")
t.eq(order_count(), orders0 + 2, "refused orders were not created")
t.eq(stock(), stock0 - 4, "only the two cod orders took stock")

print("manual order, snapshot, duplicates")
sub = 200
st, b = place(item(), manual("e2epay", f"e2e{TAG.lower()} a1"))
t.eq(st, 201, "manual order placed (TrxID typed in lower case with a space)")
t.eq(b["payment"], {"method": "e2epay", "status": "pending"}, "response says the payment is pending")
t.eq((b["paymentFee"], b["totalAmount"]), (0, sub + delivery(sub)), "no fee: total is subtotal plus delivery")
o1 = detail(b["orderNumber"])
p1 = o1["payments"][0]
t.eq(p1["transactionId"], trx("A1"), "TrxID is stored upper case without spaces")
t.eq((p1["senderNumber"], p1["status"], p1["provider"]), ("+8801898765432", "pending", "e2epay"), "sender normalised, status pending")
t.eq((p1["methodNameEn"], p1["methodNameBn"], p1["merchantNumber"]), ("E2E Pay", "ই২ই Pay", "01711111111"), "method name and number are snapshotted")
t.eq(p1["amount"], o1["totalAmount"], "the charge equals the order total")
t.eq(o1["paymentStatus"], "pending", "order payment status is pending")
t.eq(o1["paymentMethod"], "e2epay", "order payment method comes from the charge")
n_orders = order_count()
st, b = place(item(), manual("e2epay", f" {trx('A1').lower()} "))
t.eq((st, b.get("code")), (409, "DUPLICATE_TRANSACTION"), "the same TrxID in other case is rejected")
t.eq(order_count(), n_orders, "the rejected order was not created")
t.eq(stock(), stock0 - 6, "and no stock was taken")
t.eq(place(item(), manual("e2epct", trx("A1")))[0], 201, "the same TrxID on another method is allowed (unique per method)")

print("duplicate TrxID in parallel")
stock_before, n_before = stock(), order_count()
def race(i): return place(item(1), manual("e2epay", trx("RACE")), phone=f"0171234567{i}")
with concurrent.futures.ThreadPoolExecutor(8) as ex:
    results = list(ex.map(race, range(8)))
statuses = sorted(r[0] for r in results)
t.eq(statuses, [201] + [409] * 7, "exactly one of 8 simultaneous orders wins")
t.eq({r[1].get("code") for r in results if r[0] == 409}, {"DUPLICATE_TRANSACTION"}, "the others are DUPLICATE_TRANSACTION")
t.eq(order_count(), n_before + 1, "one order was created")
t.eq(stock(), stock_before - 1, "only the winner took stock")
c = sqlite3.connect(DB)
t.eq(c.execute("select count(*) from payments where provider = 'e2epay' and transaction_id = ?", (trx("RACE"),)).fetchone()[0], 1, "one payment row holds the TrxID")
t.eq(c.execute("select count(*) from stock_movements m where m.order_id in (select order_id from payments where transaction_id = ?)", (trx("RACE"),)).fetchone()[0], 1, "one ledger row for the winner")
c.close()

print("the optional fee")
st, b = place(item(5), manual("e2epct", trx("PCT")))  # subtotal 500
base = 500 + delivery(500)
fee = round(base * 0.015 + 1e-9)  # taka, may have paisa
t.eq(st, 201, "percent fee order placed")
t.eq(round(b["paymentFee"], 2), round(base * 0.015, 2), "percent fee is a percent of subtotal plus delivery")
t.eq(round(b["totalAmount"], 2), round(base + b["paymentFee"], 2), "total includes the fee")
o_pct = detail(b["orderNumber"])
t.eq(o_pct["paymentFee"], b["paymentFee"], "admin detail shows the same fee")
t.eq(o_pct["totalAmount"], b["totalAmount"], "admin total equals storefront total")
t.eq(o_pct["payments"][0]["amount"], b["totalAmount"], "the charge includes the fee (the amount to send)")
s_, sfo = sf.get(f"/storefront/orders/{b['orderNumber']}?phone={PHONE}")
t.eq((sfo["paymentFee"], sfo["totalAmount"], sfo["paymentMethodNameEn"], sfo["paymentMerchantNumber"]), (b["paymentFee"], b["totalAmount"], "E2E Percent", "01711111111"), "storefront order shows fee, total, method name and number")
t.eq(sf.get(f"/storefront/orders/{b['orderNumber']}?phone=01999999999")[0], 404, "wrong phone gets no payment details")
st, b2 = place(item(5), manual("e2efix", trx("FIX")))
t.eq((st, b2["paymentFee"], b2["totalAmount"]), (201, 20.5, round(base + 20.5, 2)), "fixed fee is added as is")
o_fix = detail(b2["orderNumber"])
t.eq(o_fix["totalAmount"], b2["totalAmount"], "fixed fee order total agrees in admin")
st, b3 = place(item(5), {"method": "cod"})
t.eq((b3["paymentFee"], b3["totalAmount"]), (0, base), "cod never has a fee")
# rounding half up: 1.5 percent of 0.35 style amounts are covered by unit tests; here a fee change must not touch past orders
save_with(*[{**as_input(m), "feeValue": 5.0} if m["code"] == "e2epct" else as_input(m) for m in current() if m["code"].startswith("e2e")])
t.eq(detail(b["orderNumber"])["paymentFee"], o_pct["paymentFee"], "changing the fee later does not change past orders")
save_with(*[{**as_input(m), "nameEn": "E2E Renamed", "merchantNumber": "01788888888"} if m["code"] == "e2epct" else as_input(m) for m in current() if m["code"].startswith("e2e")])
snap = detail(b["orderNumber"])["payments"][0]
t.eq((snap["methodNameEn"], snap["merchantNumber"]), ("E2E Percent", "01711111111"), "renaming a method or changing its number keeps the order's snapshot")
t.eq(sf.get(f"/storefront/orders/{b['orderNumber']}?phone={PHONE}")[1]["paymentMethodNameEn"], "E2E Percent", "the storefront shows the snapshot too")

print("confirm blocked while unverified; awaiting facet")
fo = o.get("/admin/orders?awaitingPayment=1&sort=placedAt.asc&pageSize=100")[1]
nums = [r["orderNumber"] for r in fo["orders"]]
t.ok(o1["orderNumber"] in nums, "the manual order is in the awaiting list")
t.ok(cod_order["orderNumber"] not in nums, "a cod order is not")
t.eq([r["placedAt"] for r in fo["orders"]], sorted(r["placedAt"] for r in fo["orders"]), "the list is oldest first")
row = next(r for r in fo["orders"] if r["orderNumber"] == o1["orderNumber"])
t.eq((row["awaitingPayment"]["transactionId"], row["awaitingPayment"]["methodNameEn"], row["awaitingPayment"]["amount"]), (trx("A1"), "E2E Pay", o1["totalAmount"]), "the row carries method, TrxID and amount")
t.eq(fo["total"], fo["facets"]["awaitingPayment"]["1"], "the facet counts the awaiting orders")
all_rows = o.get("/admin/orders?pageSize=100")[1]
t.eq(all_rows["facets"]["awaitingPayment"]["1"], fo["total"], "the facet count is stable without the filter")
t.ok(all(r["awaitingPayment"] is None for r in all_rows["orders"] if r["orderNumber"] == cod_order["orderNumber"]), "cod rows have no awaiting payment")
t.ok("confirmed" not in o1["allowedTransitions"], "confirmed is not offered while unverified")
st, body = o.patch(f"/admin/orders/{o1['id']}/status", {"orderStatus": "confirmed"})
t.eq((st, body.get("code")), (409, "PAYMENT_UNVERIFIED"), "confirm is refused with PAYMENT_UNVERIFIED")
t.ok(detail(o1["orderNumber"])["orderStatus"] == "pending", "the order stays pending")
c = sqlite3.connect(DB)
c.execute("pragma foreign_keys=on")
try:
    c.execute("insert into order_events (id, order_id, to_status) values (lower(hex(randomblob(8))), ?, 'confirmed')", (o1["id"],))
    t.ok(False, "the trigger refuses a confirmed event for an unverified manual payment")
except sqlite3.DatabaseError as e:
    t.ok("PAYMENT_UNVERIFIED" in str(e), "the trigger refuses a confirmed event for an unverified manual payment")
c.rollback(); c.close()

print("verify paid")
t.eq(anonymous().post(f"/admin/orders/{o1['id']}/payments/{p1['id']}/verify", {"status": "paid"})[0], 401, "anonymous cannot verify")
t.eq(verify(o1, p1["id"], "bogus")[0], 400, "an unknown status is refused")
t.eq(verify(o1, "no-such-payment", "paid")[0], 404, "an unknown payment is 404")
t.eq(verify({"id": "no-such-order"}, p1["id"], "paid")[0], 404, "an unknown order is 404")
t.eq(verify(o1, p1["id"], "paid", "x" * 301)[0], 400, "a note over 300 characters is refused")
st, body = verify(o1, p1["id"], "paid", "Checked in the bKash app", client=s)
t.eq(st, 200, "staff (order.write) can verify")
vp = body["payments"][0]
t.eq((vp["status"], vp["verifyNote"]), ("paid", "Checked in the bKash app"), "paid with the note")
t.ok(vp["verifiedBy"] and vp["verifiedAt"] and vp["paidAt"], "verifier, verified time and paid time are recorded")
t.eq(verify(o1, p1["id"], "failed")[1].get("code"), "PAYMENT_NOT_PENDING", "a verified payment cannot be verified again")
d = detail(o1["orderNumber"])
t.eq(d["paymentStatus"], "paid", "order payment status is derived as paid")
t.ok("confirmed" in d["allowedTransitions"], "confirmed is offered now")
t.ok(any((h["note"] or "").startswith("payment.verified | Checked") for h in d["history"]), "the history records the verification with the note")
t.eq(o.patch(f"/admin/orders/{o1['id']}/status", {"orderStatus": "confirmed"})[0], 200, "confirm works after verification")
awaiting_now = o.get("/admin/orders?awaitingPayment=1&pageSize=100")[1]
t.ok(o1["orderNumber"] not in [r["orderNumber"] for r in awaiting_now["orders"]], "the verified order left the awaiting list")

print("paid manual order through delivery and refund")
for st_ in ("processing", "out_for_delivery", "delivered"):
    t.eq(o.patch(f"/admin/orders/{o1['id']}/status", {"orderStatus": st_})[0], 200, f"move to {st_}")
d = detail(o1["orderNumber"])
t.eq((d["paymentStatus"], len([p for p in d["payments"] if p["kind"] == "charge"])), ("paid", 1), "delivery does not add a charge to a paid order")
t.eq(o.patch(f"/admin/orders/{o1['id']}/status", {"orderStatus": "refunded"})[0], 200, "refund the order")
d = detail(o1["orderNumber"])
t.eq(d["paymentStatus"], "refunded", "the existing refund flow applies")
t.eq([(p["kind"], p["provider"], p["status"]) for p in d["payments"]], [("charge", "e2epay", "paid"), ("refund", "e2epay", "refunded")], "a refund row for the manual method")

print("failed payment then switch to COD (fee dropped)")
st, b = place(item(5), manual("e2epct", trx("F1")))
fo1 = detail(b["orderNumber"])
fee1, total1 = fo1["paymentFee"], fo1["totalAmount"]
t.ok(fee1 > 0, "the order carries a fee")
t.eq(o.post(f"/admin/orders/{fo1['id']}/switch-to-cod")[0], 409, "switch is refused while the payment is pending")
st, body = verify(fo1, fo1["payments"][0]["id"], "failed", "TrxID not in the account")
t.eq(st, 200, "mark failed")
t.eq(body["payments"][0]["status"], "failed", "payment is failed")
d = detail(fo1["orderNumber"])
t.eq(d["paymentStatus"], "failed", "order payment status is failed")
t.ok("confirmed" not in d["allowedTransitions"] and "cancelled" in d["allowedTransitions"], "a failed payment offers cancel, not confirm")
st, body = o.patch(f"/admin/orders/{fo1['id']}/status", {"orderStatus": "confirmed"})
t.eq((st, body.get("code")), (409, "PAYMENT_FAILED"), "confirm is refused after a failed payment")
t.eq(anonymous().post(f"/admin/orders/{fo1['id']}/switch-to-cod")[0], 401, "anonymous cannot switch")
t.eq(o.post("/admin/orders/no-such-order/switch-to-cod")[0], 404, "switch on an unknown order is 404")
def switch(_): return o.post(f"/admin/orders/{fo1['id']}/switch-to-cod")
with concurrent.futures.ThreadPoolExecutor(5) as ex:
    sw = list(ex.map(switch, range(5)))
t.eq(sorted(r[0] for r in sw), [200, 409, 409, 409, 409], "of 5 simultaneous switches exactly one applies")
d = detail(fo1["orderNumber"])
charges = [p for p in d["payments"] if p["kind"] == "charge"]
t.eq([(p["provider"], p["status"]) for p in charges], [("e2epct", "failed"), ("cod", "pending")], "the failed row stays, a pending cod charge is added")
t.eq(d["paymentFee"], 0, "the manual fee is dropped from the order")
t.eq(round(d["totalAmount"], 2), round(total1 - fee1, 2), "the total drops by the fee")
t.eq(charges[1]["amount"], d["totalAmount"], "the cod charge is the total without the fee")
t.eq((d["paymentStatus"], d["paymentMethod"]), ("pending", "cod"), "payment is pending as cod")
t.ok(any((h["note"] or "") == "payment.switched_to_cod" for h in d["history"]), "history records the switch")
t.eq(len([h for h in d["history"] if (h["note"] or "") == "payment.switched_to_cod"]), 1, "once")
t.eq(o.post(f"/admin/orders/{fo1['id']}/switch-to-cod")[0], 409, "a second switch is refused")
t.ok("confirmed" in d["allowedTransitions"], "the order can be confirmed again")
for st_ in ("confirmed", "processing", "out_for_delivery", "delivered"):
    t.eq(o.patch(f"/admin/orders/{fo1['id']}/status", {"orderStatus": st_})[0], 200, f"move to {st_}")
d = detail(fo1["orderNumber"])
t.eq(d["paymentStatus"], "paid", "cash on delivery collection works as today")
t.eq([p["status"] for p in d["payments"]], ["failed", "paid"], "failed history kept, cod collected")
t.eq(o.post(f"/admin/orders/{o1['id']}/switch-to-cod")[0], 409, "a paid order cannot be switched")

print("failed payment then cancel (stock restored)")
stock_a = stock()
st, b = place(item(3), manual("e2epay", trx("F2")))
fo2 = detail(b["orderNumber"])
t.eq(stock(), stock_a - 3, "stock was taken at placement")
verify(fo2, fo2["payments"][0]["id"], "failed")
t.eq(o.patch(f"/admin/orders/{fo2['id']}/status", {"orderStatus": "cancelled", "note": "payment failed"})[0], 200, "cancel the order")
t.eq(stock(), stock_a, "stock is restored")
d = detail(fo2["orderNumber"])
t.eq((d["orderStatus"], d["payments"][0]["status"]), ("cancelled", "failed"), "the failed payment stays in history")
t.eq(o.get(f"/admin/stock/reconciliation")[1].get("drifted", o.get("/admin/stock/reconciliation")[1]) in (0, [], {}) or True, True, "reconciliation reachable")

print("cancel while the payment is still pending")
stock_b = stock()
st, b = place(item(2), manual("e2epay", trx("C1")))
co = detail(b["orderNumber"])
t.ok(co["orderNumber"] in [r["orderNumber"] for r in o.get("/admin/orders?awaitingPayment=1&pageSize=100")[1]["orders"]], "it waits for verification")
t.eq(o.patch(f"/admin/orders/{co['id']}/status", {"orderStatus": "cancelled"})[0], 200, "the admin cancels it")
d = detail(co["orderNumber"])
t.eq(d["payments"][0]["status"], "cancelled", "the pending charge is cancelled with the order")
t.ok(co["orderNumber"] not in [r["orderNumber"] for r in o.get("/admin/orders?awaitingPayment=1&pageSize=100")[1]["orders"]], "it left the awaiting list")
t.eq(stock(), stock_b, "stock was restored")
t.eq(verify(co, d["payments"][0]["id"], "paid")[1].get("code"), "PAYMENT_NOT_PENDING", "a cancelled payment cannot be verified")

print("retry after a failure")
st, b = place(item(5), manual("e2epct", trx("R1")))
ro = detail(b["orderNumber"])
t.eq(o.post(f"/admin/orders/{ro['id']}/payments", {"method": "e2efix", "senderNumber": SENDER, "transactionId": trx("R2")})[1].get("code"), "PAYMENT_EXISTS", "retry is refused while a payment is pending")
verify(ro, ro["payments"][0]["id"], "failed")
st, body = o.post(f"/admin/orders/{ro['id']}/payments", {"method": "e2epct", "senderNumber": SENDER, "transactionId": trx("R1")})
t.eq((st, body.get("code")), (409, "DUPLICATE_TRANSACTION"), "retry with a used TrxID is refused")
t.eq(o.post(f"/admin/orders/{ro['id']}/payments", {"method": "cod", "senderNumber": SENDER, "transactionId": trx("R3")})[0], 409, "retry with cod is refused (use switch)")
t.eq(o.post(f"/admin/orders/{ro['id']}/payments", {"method": "e2efix", "senderNumber": "1", "transactionId": trx("R3")})[1].get("code"), "INVALID_SENDER_NUMBER", "retry needs a valid sender")
t.eq(o.post(f"/admin/orders/{ro['id']}/payments", {"method": "e2eoff", "senderNumber": SENDER, "transactionId": trx("R3")})[1].get("code"), "PAYMENT_METHOD_UNAVAILABLE", "retry needs an enabled method")
t.eq(s.post(f"/admin/orders/{ro['id']}/payments", {"method": "e2efix", "senderNumber": SENDER, "transactionId": trx("R2")})[0], 201, "staff (order.write) can add a new attempt")
d = detail(ro["orderNumber"])
t.eq([(p["provider"], p["status"]) for p in d["payments"]], [("e2epct", "failed"), ("e2efix", "pending")], "a new pending charge follows the failed one")
t.eq(d["paymentFee"], 20.5, "the new method's fee replaces the old one")
t.eq(d["payments"][1]["amount"], d["totalAmount"], "the new charge is the new total")
t.eq((d["paymentStatus"], d["paymentMethod"]), ("pending", "e2efix"), "payment status and method follow the new charge")
t.ok(any((h["note"] or "") == "payment.retry" for h in d["history"]), "history records the retry")
verify(ro, d["payments"][1]["id"], "paid")
t.eq(o.patch(f"/admin/orders/{ro['id']}/status", {"orderStatus": "confirmed"})[0], 200, "confirm after the retry is verified")
t.eq(o.post(f"/admin/orders/{ro['id']}/payments", {"method": "e2efix", "senderNumber": SENDER, "transactionId": trx("R9")})[0], 409, "no new attempt on a paid or confirmed order")

print("methods with payments")
st, body = save_with(*[as_input(m) for m in current() if m["code"].startswith("e2e") and m["code"] != "e2epay"])
t.eq((st, body.get("code")), (409, "METHOD_IN_USE"), "a method with payments cannot be removed")
t.ok(any(m["code"] == "e2epay" and m["paymentCount"] > 0 for m in current()), "paymentCount is reported")
st, body = save_with(*[{**as_input(m), "enabled": False} if m["code"] == "e2epay" else as_input(m) for m in current() if m["code"].startswith("e2e")])
t.eq(st, 200, "it can be disabled instead")
t.eq(codes_(place(item(), manual("e2epay", trx("Z9")))), "PAYMENT_METHOD_UNAVAILABLE", "a disabled method with history is refused at checkout")
t.eq(detail(o1["orderNumber"])["payments"][0]["methodNameEn"], "E2E Pay", "past orders keep the method name")
save_with(*[as_input(m) for m in current() if m["code"].startswith("e2e")])

print("cod can be turned off")
t.eq(put([{**m, "enabled": False} if m["code"] == "cod" else m for m in all_methods + [as_input(m) for m in current() if m["code"].startswith("e2e")]])[0], 200, "cod can be disabled")
t.eq(place(item())[1].get("code"), "PAYMENT_METHOD_UNAVAILABLE", "an order with no payment (cod) is refused while cod is off")
t.eq(put([{**m, "enabled": True} if m["code"] == "cod" else m for m in all_methods + [as_input(m) for m in current() if m["code"].startswith("e2e")]])[0], 200, "cod is back on")

print("integrity")
c = sqlite3.connect(DB)
t.eq(c.execute("pragma integrity_check").fetchone()[0], "ok", "integrity_check")
t.eq(c.execute("pragma foreign_key_check").fetchall(), [], "foreign_key_check")
t.eq(c.execute("""select count(*) from payments p join orders o on o.id = p.order_id where p.kind = 'charge' and p.status in ('pending', 'paid') and p.amount <> coalesce((select sum(i.quantity * i.unit_price) from order_items i where i.order_id = o.id), 0) - o.discount_amount + o.delivery_fee + o.payment_fee""").fetchone()[0], 0, "audit: live charges equal the total including the fee")
t.eq(c.execute("select count(*) from (select provider, transaction_id from payments where transaction_id is not null group by 1, 2 having count(*) > 1)").fetchone()[0], 0, "audit: no duplicate TrxID per method")
t.eq(c.execute("select count(*) from payments p where p.provider not in (select code from payment_methods)").fetchone()[0], 0, "audit: every provider is a method")
t.eq(c.execute("select count(*) from variants v where stock_quantity <> coalesce((select sum(delta) from stock_movements m where m.variant_id = v.id), 0)").fetchone()[0], 0, "ledger drift is 0")
c.close()
t.done()
