"""Variants end to end against wrangler dev: units, options, attributes, variant CRUD and limits, SKU
uniqueness, oversell, orders per variant, cancel restores stock, attribute filter facets, snapshots.
All test rows are prefixed E2E; run e2e_cleanup.py afterwards (orders cannot be deleted through the API)."""
import concurrent.futures
import uuid

from e2e_auth import Checks, adjust, anonymous, owner

t = Checks("state")
o = owner()
sf = anonymous()
TAG = uuid.uuid4().hex[:6].upper()


def variant(sku, price=100, unit="unit-kg", qty=1, stock=10, values=(), **extra):
    return {"sku": sku, "price": price, "unitId": unit, "unitQuantity": qty, "stockQuantity": stock,
            "optionValues": [{"optionId": a, "valueId": b} for a, b in values], **extra}


def order(items, phone="01712345678", **extra):
    return sf.post("/storefront/orders", {"customerName": "E2E Customer", "customerPhone": phone, "deliveryZoneId": zone,
                                           "deliveryAddress": "E2E road 1, Dhaka", "deliverySlot": "any", "items": items, **extra})


def stock_of(pid):
    return {v["id"]: v["stockQuantity"] for v in o.get(f"/admin/products/{pid}")[1]["product"]["variants"]}


s, b = sf.get("/storefront/catalog")
zone = b["deliveryZones"][0]["id"]
cat = b["categories"][0]["id"]
before_units = o.get("/admin/products?pageSize=10")[1]["summary"]["units"]

print("units")
s, b = o.get("/admin/settings/units")
codes = {r["code"]: r for r in b["rows"]}
t.eq(sorted(codes), ["g", "kg", "litre", "ml", "pack", "piece"], "seeded units")
t.eq(sum(1 for r in b["rows"] if r["factor"] == 1 and r["dimension"] == "weight"), 1, "one base unit per dimension")
s, b = o.post("/admin/settings/units", {"dimension": "count", "code": "e2edozen", "nameBn": "ডজন", "nameEn": "E2E Dozen", "symbolBn": "ডজন", "symbolEn": "dz", "factor": 12})
t.eq(s, 201, "create unit dozen")
dozen = b["id"]
t.eq(o.post("/admin/settings/units", {"dimension": "count", "code": "e2edozen", "nameBn": "x", "nameEn": "x", "symbolBn": "x", "symbolEn": "x", "factor": 12})[0], 409, "duplicate unit code is 409")
t.eq(o.post("/admin/settings/units", {"dimension": "weight", "code": "e2ebase", "nameBn": "x", "nameEn": "x", "symbolBn": "x", "symbolEn": "x", "factor": 1})[0], 400, "second base unit refused")
t.eq(o.patch(f"/admin/settings/units/{codes['kg']['id']}", {"factor": 999})[0], 409, "factor of a used unit cannot change")
t.eq(o.patch(f"/admin/settings/units/{codes['kg']['id']}", {"dimension": "volume"})[0], 409, "dimension of a used unit cannot change")
t.eq(o.delete(f"/admin/settings/units/{codes['kg']['id']}")[0], 409, "a used unit cannot be deleted")
t.eq(o.patch(f"/admin/settings/units/{codes['kg']['id']}", {"status": "active", "nameEn": "Kilogram"})[0], 200, "rename of a used unit works")
t.eq(o.patch(f"/admin/settings/units/{dozen}", {"factor": 24})[0], 200, "unused unit factor can change")

print("options and attributes")
s, b = o.post("/admin/settings/options", {"nameBn": "ই২ই ওজন", "nameEn": f"E2E Weight {TAG}", "values": [{"labelBn": "৯০০ গ্রাম", "labelEn": "900 g"}, {"labelBn": "১.২ কেজি", "labelEn": "1.2 kg"}]})
t.eq(s, 201, "create option with values")
opt_w = b["id"]
s, b = o.post("/admin/settings/options", {"nameBn": "ই২ই প্যাক", "nameEn": f"E2E Pack {TAG}", "values": []})
opt_p = b["id"]
t.eq(o.post("/admin/settings/options", {"nameBn": "x", "nameEn": f"e2e weight {TAG}", "values": []})[0], 409, "duplicate option name (case-insensitive) is 409")
s, b = o.post(f"/admin/settings/options/{opt_p}/values", {"labelBn": "১টি", "labelEn": "1 pc"})
t.eq(s, 201, "add option value")
t.eq(o.post(f"/admin/settings/options/{opt_p}/values", {"labelBn": "১টি", "labelEn": "1 PC"})[0], 409, "duplicate value text is 409")
o.post(f"/admin/settings/options/{opt_p}/values", {"labelBn": "২টি", "labelEn": "2 pc"})
rows = {r["id"]: r for r in o.get("/admin/settings/options?pageSize=100")[1]["rows"]}
vw = {v["labelEn"]: v["id"] for v in rows[opt_w]["values"]}
vp = {v["labelEn"]: v["id"] for v in rows[opt_p]["values"]}
t.eq(sorted(vw), ["1.2 kg", "900 g"], "option values listed")
opts4 = []
for i in range(3):
    s, b = o.post("/admin/settings/options", {"nameBn": "অপশন", "nameEn": f"E2E Extra{i} {TAG}", "values": [{"labelBn": "ক", "labelEn": "A"}]})
    opts4.append(b["id"])
s, b = o.post("/admin/settings/attributes", {"nameBn": "ই২ই উৎস", "nameEn": f"E2E Origin {TAG}", "isFilter": True, "values": [{"labelBn": "বাংলাদেশ", "labelEn": "Bangladesh"}, {"labelBn": "ভারত", "labelEn": "India"}]})
t.eq(s, 201, "create attribute")
attr = b["id"]
rows = {r["id"]: r for r in o.get("/admin/settings/attributes?pageSize=100")[1]["rows"]}
av = {v["labelEn"]: v["id"] for v in rows[attr]["values"]}
t.eq(rows[attr]["isFilter"], True, "attribute filter flag stored")

print("product with variants")
body = {
    "name": f"E2E Hilsa {TAG}", "options": [{"optionId": opt_w, "valueIds": list(vw.values())}, {"optionId": opt_p, "valueIds": list(vp.values())}],
    "attributes": [{"attributeId": attr, "valueId": av["Bangladesh"]}],
    "images": [{"id": f"img-{TAG}-1", "url": "/media/products/e2e-1.jpg", "isPrimary": True}, {"id": f"img-{TAG}-2", "url": "/media/products/e2e-2.jpg"}],
    "variants": [variant(f"E2E-{TAG}-{i}", price=100 + i, stock=5, values=[(opt_w, w), (opt_p, p)], approximateWeight=True,
                         imageId=f"img-{TAG}-2" if i == 0 else None)
                 for i, (w, p) in enumerate((w, p) for w in vw.values() for p in vp.values())],
}
s, b = o.post("/admin/products", body)
t.eq(s, 201, f"create product with 4 variants ({b})")
pid = b["id"]
s, b = o.get(f"/admin/products/{pid}")
p = b["product"]
t.eq(len(p["variants"]), 4, "four variants saved")
t.eq(p["stockTotal"], 20, "stock total is the sum")
t.eq((p["priceMin"], p["priceMax"]), (100, 103), "price range")
t.ok(all(v["titleEn"] for v in p["variants"]), "variant titles derived from option values")
t.eq(p["variants"][0]["imageId"], f"img-{TAG}-2", "variant image saved")
t.ok(p["variants"][0]["approximateWeight"], "approximate weight saved")
t.eq(p["attributes"], [{"attributeId": attr, "valueId": av["Bangladesh"]}], "attribute assigned")
t.eq(len(o.get(f"/admin/products/{pid}/stock-movements")[1]["movements"]), 4, "opening stock written to the ledger")
vids = [v["id"] for v in p["variants"]]
t.eq(o.get(f"/admin/products?q=E2E-{TAG}-2")[1]["total"], 1, "list search finds a product by variant SKU")
t.eq(o.get("/admin/products?q=Hilsa")[1]["total"] >= 1, True, "list search by name")

print("validation")
t.eq(o.post("/admin/products", {**body, "name": "E2E dup", "variants": [variant(f"E2E-{TAG}-0", values=[(opt_w, list(vw.values())[0]), (opt_p, list(vp.values())[0])])], "options": body["options"], "images": []})[0], 409, "SKU taken by another product is 409")
s, b = o.post("/admin/products", {"name": "E2E dup barcode", "variants": [variant("E2E-X1", unit="unit-piece", barcode=f"BC{TAG}")]})
t.eq(s, 201, "create product with barcode")
bc_pid = b["id"]
s, b = o.post("/admin/products", {"name": "E2E dup barcode 2", "variants": [variant("E2E-X2", unit="unit-piece", barcode=f"bc{TAG}")]})
t.eq((s, b.get("code")), (409, "BARCODE_TAKEN"), "barcode taken (case-insensitive) is 409")
t.eq(o.get(f"/admin/products?q=BC{TAG}")[1]["total"], 1, "list search finds a product by barcode")
t.eq(o.post("/admin/products", {"name": "E2E same sku twice", "variants": [variant("E2E-S", unit="unit-piece"), variant("E2E-S", unit="unit-piece")]})[0], 400, "same SKU twice in the body is 400")
t.eq(o.post("/admin/products", {"name": "E2E two defaults", "variants": [variant("E2E-D1", unit="unit-piece"), variant("E2E-D2", unit="unit-piece")]})[0], 400, "two variants without options is 400")
four = [opt_w, opt_p, *opts4[:2]]
vals = {opt_w: [list(vw.values())[0]], opt_p: [list(vp.values())[0]]}
for i in opts4[:2]:
    vals[i] = [o.get("/admin/settings/options?pageSize=100")[1]["rows"][0]["values"][0]["id"]]
s, b = o.post("/admin/products", {"name": "E2E four options", "options": [{"optionId": i, "valueIds": [list(vals.get(i, ["x"]))[0]]} for i in four], "variants": [variant("E2E-4O", values=[(i, vals[i][0]) for i in four])]})
t.eq((s, b.get("code")), (400, "TOO_MANY_OPTIONS"), "more than 3 options is refused")
s, b = o.post("/admin/settings/options", {"nameBn": "শত", "nameEn": f"E2E Hundred {TAG}", "values": [{"labelBn": f"ক{i}", "labelEn": f"v{i}"} for i in range(101)]})
hundred = b["id"]
hv = [v["id"] for v in next(r for r in o.get("/admin/settings/options?pageSize=100&q=Hundred")[1]["rows"] if r["id"] == hundred)["values"]]
rows101 = [variant(f"E2E-H{TAG}-{i}", unit="unit-piece", stock=0, values=[(hundred, hv[i])]) for i in range(101)]
s, b = o.post("/admin/products", {"name": "E2E 101", "options": [{"optionId": hundred, "valueIds": hv}], "variants": rows101})
t.eq((s, b.get("code")), (400, "TOO_MANY_VARIANTS"), "101 variants refused")
s, b = o.post("/admin/products", {"name": "E2E 100", "options": [{"optionId": hundred, "valueIds": hv[:100]}], "variants": rows101[:100]})
t.eq(s, 201, f"100 variants accepted ({b})")
h100 = b["id"]
t.eq(len(o.get(f"/admin/products/{h100}")[1]["product"]["variants"]), 100, "100 variants stored")
t.eq(o.post("/admin/products", {"name": "E2E dup combo", "options": [{"optionId": opt_w, "valueIds": list(vw.values())}], "variants": [variant("E2E-C1", values=[(opt_w, hv[0])]), variant("E2E-C2", values=[(opt_w, list(vw.values())[0])])]})[0], 400, "a value not selected for the product is 400")
t.eq(o.post("/admin/products", {"name": "E2E dup combo 2", "options": [{"optionId": opt_w, "valueIds": list(vw.values())}], "variants": [variant("E2E-C1", values=[(opt_w, list(vw.values())[0])]), variant("E2E-C2", values=[(opt_w, list(vw.values())[0])])]})[0], 400, "duplicate combination is 400")
t.eq(o.post("/admin/products", {"name": "E2E compare", "variants": [variant("E2E-CMP", unit="unit-piece", price=100, compareAtPrice=50)]})[0], 400, "compare-at below price is 400")
t.eq(o.put(f"/admin/products/{pid}", {**body, "variants": []})[0], 400, "a product needs at least one variant")
t.eq(adjust(o, "damaged", [(vids[0], -999)])[0], 409, "stock cannot go below zero")
t.eq(adjust(o, "received", [(vids[0], 2)])[0], 200, "stock received")
t.eq(stock_of(pid)[vids[0]], 7, "stock changed on that variant only")
t.eq(sum(stock_of(pid).values()), 22, "other variants untouched")
t.eq(adjust(o, "correction", [(vids[0], -2)])[0], 200, "stock corrected back")

print("variant CRUD")
cur = o.get(f"/admin/products/{pid}")[1]["product"]
def put_body(variants_, **kw):
    return {"name": cur["name"], "options": [{"optionId": x["optionId"], "valueIds": x["valueIds"]} for x in cur["options"]],
            "attributes": cur["attributes"], "variants": variants_, **kw}
def v_in(v, **kw):
    return {"id": v["id"], "sku": v["sku"], "barcode": v["barcode"], "price": v["price"], "compareAtPrice": v["compareAtPrice"], "costPrice": v["costPrice"],
            "unitId": v["unitId"], "unitQuantity": v["unitQuantity"], "continueSelling": v["continueSelling"], "approximateWeight": v["approximateWeight"],
            "imageId": v["imageId"], "status": v["status"], "optionValues": v["optionValues"], **kw}
keep = [v_in(v) for v in cur["variants"]]
keep[1]["price"] = 250.5
keep[1]["compareAtPrice"] = 300
keep[1]["costPrice"] = 180
s, b = o.put(f"/admin/products/{pid}", put_body(keep))
t.eq(s, 200, f"update variant price ({b})")
v1 = next(v for v in o.get(f"/admin/products/{pid}")[1]["product"]["variants"] if v["id"] == keep[1]["id"])
t.eq((v1["price"], v1["compareAtPrice"], v1["costPrice"], v1["stockQuantity"]), (250.5, 300, 180, 5), "price changed, stock untouched")
s, b = o.put(f"/admin/products/{pid}", put_body(keep[:3]))
t.eq(s, 200, "remove a variant without orders")
t.eq(len(o.get(f"/admin/products/{pid}")[1]["product"]["variants"]), 3, "variant deleted")
t.eq(o.get(f"/admin/products/{pid}/stock-movements")[1]["total"], 5, "its ledger rows went with it (3 openings + received + correction)")
t.eq(o.patch(f"/admin/products/{pid}", {"storefront": {"status": "published"}})[0], 200, "publish the product")
t.eq(o.patch(f"/admin/products/{pid}", {"status": "active"})[0], 200, "product patch")
cur = o.get(f"/admin/products/{pid}")[1]["product"]
keep = [v_in(v) for v in cur["variants"]]
s, b = o.put(f"/admin/products/{pid}", put_body(keep, images=[{"id": f"img-{TAG}-1", "url": "/media/products/e2e-1.jpg", "isPrimary": True}]))
t.eq(s, 200, "remove an image")
t.eq([v["imageId"] for v in o.get(f"/admin/products/{pid}")[1]["product"]["variants"]][0], None, "deleting an image clears the variant reference")
cur = o.get(f"/admin/products/{pid}")[1]["product"]
vids = [v["id"] for v in cur["variants"]]

print("storefront variants and filters")
s, b = sf.get("/storefront/catalog")
card = next(x for x in b["products"] if x["productId"] == pid)
t.ok(card["hasVariants"] and card["inStock"], "card has variants and stock")
t.eq(card["priceFrom"], 100, "card shows the lowest price")
facet = next((a for a in b["facets"]["attributes"] if a["id"] == attr), None)
t.ok(facet is not None, "filterable attribute is in the facets")
t.eq({v["labelEn"]: v["count"] for v in facet["values"]}, {"Bangladesh": 1}, "facet counts published products")
s, b = sf.get(f"/storefront/catalog?attr={attr}:{av['Bangladesh']}")
t.ok(any(x["productId"] == pid for x in b["products"]), "attribute filter keeps the product")
s, b = sf.get(f"/storefront/catalog?attr={attr}:{av['India']}")
t.ok(not any(x["productId"] == pid for x in b["products"]), "another value filters it out")
t.eq(next(a for a in b["facets"]["attributes"] if a["id"] == attr)["values"][0]["labelEn"], "Bangladesh", "facet of the attribute ignores its own selection")
slug = card["slug"]
s, b = sf.get(f"/storefront/products/{slug}")
d = b["product"]
t.eq(len(d["variants"]), 3, "detail lists variants")
t.eq(len(d["options"]), 2, "detail lists options")
t.ok(d["variants"][0]["unitLabelBn"].strip() != "", "variant unit label")
t.ok(all("sku" not in v for v in d["variants"]), "storefront variants do not expose SKUs")

print("orders")
t.eq(order([{"productId": pid, "quantity": 1}])[0], 400, "old productId payload is refused")
s, b = order([{"variantId": vids[0], "quantity": 2}, {"variantId": vids[1], "quantity": 1}])
t.eq(s, 201, f"order with two variants ({b})")
num1 = b["orderNumber"]
st = stock_of(pid)
t.eq((st[vids[0]], st[vids[1]], st[vids[2]]), (3, 4, 5), "only the ordered variants lost stock")
s, b = sf.get(f"/storefront/orders/{num1}?phone=01712345678")
t.eq(len(b["items"]), 2, "order page shows both lines")
t.ok(all(i["variantTitle"] for i in b["items"]), "order lines carry the variant title")
price_at_sale = {i["productName"]: i["unitPrice"] for i in b["items"]}
t.eq(order([{"variantId": vids[0], "quantity": 4}])[0], 409, "oversell is blocked")
t.eq(stock_of(pid)[vids[0]], 3, "failed order leaves stock alone")
# the last unit, two at once
def last(_):
    return order([{"variantId": vids[0], "quantity": 3}], phone="01812345678")[0]
with concurrent.futures.ThreadPoolExecutor(2) as ex:
    codes_ = sorted(ex.map(last, range(2)))
t.eq(codes_, [201, 409], "two simultaneous orders for the last units: one wins")
t.eq(stock_of(pid)[vids[0]], 0, "stock is zero, not negative")
s, b = o.get(f"/admin/products?pageSize=10&q=E2E-{TAG}")
t.eq(b["products"][0]["stockLevel"], "low", "list stock level reflects the total")
# continue selling
cur = o.get(f"/admin/products/{pid}")[1]["product"]
keep = [v_in(v) for v in cur["variants"]]
keep[0]["continueSelling"] = True
t.eq(o.put(f"/admin/products/{pid}", put_body(keep))[0], 200, "turn on continue selling")
s, b = order([{"variantId": vids[0], "quantity": 2}], phone="01912345678")
t.eq(s, 201, "backorder accepted with continue selling")
t.eq(stock_of(pid)[vids[0]], -2, "stock goes negative by the ordered amount")
keep[0]["continueSelling"] = False
s, b = o.put(f"/admin/products/{pid}", put_body(keep))
t.eq((s, b.get("code")), (409, "NEGATIVE_STOCK"), "cannot turn continue selling off while stock is negative")
d = sf.get(f"/storefront/products/{slug}")[1]["product"]
t.eq(next(v for v in d["variants"] if v["id"] == vids[0])["inStock"], True, "continue selling variant stays orderable")
t.eq(o.get("/admin/stock/reconciliation")[1]["mismatches"], [], "ledger matches stock")
# snapshots and cancel
num3 = b_num = None
s, ords = o.get("/admin/orders?pageSize=100&q=0171")
oid = next(x["id"] for x in ords["orders"] if x["orderNumber"] == num1)
cur_name = cur["name"]
cur2 = o.get(f"/admin/products/{pid}")[1]["product"]
keep = [v_in(v) for v in cur2["variants"]]
for k in keep:
    k["price"] = k["price"] + 50
    k["compareAtPrice"] = None
t.eq(o.put(f"/admin/products/{pid}", {**put_body(keep), "name": cur_name + " renamed"})[0], 200, "reprice and rename after the sale")
s, b = sf.get(f"/storefront/orders/{num1}?phone=01712345678")
t.eq({i["productName"]: i["unitPrice"] for i in b["items"]}, price_at_sale, "order keeps name and price of the sale")
s, od = o.get(f"/admin/orders/{oid}")
t.ok(all(i["variantTitle"] and i["sku"] for i in od["order"]["items"]), "admin order shows variant title and SKU")
t.eq(o.patch(f"/admin/orders/{oid}/status", {"orderStatus": "cancelled"})[0], 200, "cancel the order")
st = stock_of(pid)
t.eq((st[vids[0]], st[vids[1]]), (0, 5), "cancel restores the variant stock")
t.eq(o.get("/admin/stock/reconciliation")[1]["mismatches"], [], "ledger still matches after the cancel")
# archive instead of delete
cur3 = o.get(f"/admin/products/{pid}")[1]["product"]
keep = [v_in(v) for v in cur3["variants"]]
omitted = keep.pop(1)
t.eq(o.put(f"/admin/products/{pid}", put_body(keep))[0], 200, "omit a variant that has orders")
after = {v["id"]: v for v in o.get(f"/admin/products/{pid}")[1]["product"]["variants"]}
t.eq(after[omitted["id"]]["status"], "archived", "a variant with orders is archived, not deleted")
t.eq(o.delete(f"/admin/products/{pid}")[0], 409, "a product with orders cannot be deleted")
d = sf.get(f"/storefront/products/{slug}")[1]["product"]
t.ok(omitted["id"] not in [v["id"] for v in d["variants"]], "archived variant is hidden from the storefront")
t.ok(o.get("/admin/variants?q=E2E&pageSize=10")[1]["total"] >= 3, "variant search endpoint")
t.eq(o.get(f"/admin/variants?barcode=BC{TAG}")[1]["total"], 1, "barcode lookup finds the variant")

print("delete and totals")
for x in (bc_pid, h100):
    t.eq(o.delete(f"/admin/products/{x}")[0], 200, "delete product without orders")
t.eq(o.delete(f"/admin/settings/options/{opt_w}")[0], 409, "an option used by a product cannot be deleted")
t.eq(o.delete(f"/admin/settings/attributes/{attr}")[0], 409, "an attribute used by a product cannot be deleted")
t.eq(o.get("/admin/stock/reconciliation")[1]["mismatches"], [], "final reconciliation is clean")
print("created:", pid, "tag", TAG)
t.done()
