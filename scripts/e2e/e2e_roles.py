"""Roles on the variants feature: owner edits the libraries, staff reads them and edits products and variants."""
from e2e_auth import Checks, adjust, owner, staff

t = Checks("roles")
o, s = owner(), staff()
unit = {"dimension": "count", "code": "e2eroles", "nameBn": "র", "nameEn": "E2E Roles", "symbolBn": "র", "symbolEn": "r", "factor": 5}

print("libraries")
for path in ("units", "options", "attributes"):
    t.eq(s.get(f"/admin/settings/{path}")[0], 200, f"staff reads {path}")
t.eq(s.post("/admin/settings/units", unit)[0], 403, "staff cannot create a unit")
status, body = o.post("/admin/settings/units", unit)
t.eq(status, 201, "owner creates a unit")
uid = body["id"]
t.eq(s.patch(f"/admin/settings/units/{uid}", {"nameEn": "E2E Roles 2"})[0], 403, "staff cannot edit a unit")
t.eq(s.delete(f"/admin/settings/units/{uid}")[0], 403, "staff cannot delete a unit")
t.eq(s.post("/admin/settings/options", {"nameBn": "র", "nameEn": "E2E Roles opt", "values": []})[0], 403, "staff cannot create an option")
t.eq(s.post("/admin/settings/attributes", {"nameBn": "র", "nameEn": "E2E Roles attr", "values": []})[0], 403, "staff cannot create an attribute")
status, body = o.post("/admin/settings/options", {"nameBn": "র", "nameEn": "E2E Roles opt", "values": [{"labelBn": "ক", "labelEn": "A"}]})
t.eq(status, 201, "owner creates an option")
oid = body["id"]
t.eq(s.post(f"/admin/settings/options/{oid}/values", {"labelBn": "খ", "labelEn": "B"})[0], 403, "staff cannot add an option value")

print("products")
variant = {"sku": "E2E-ROLE-1", "price": 50, "unitId": "unit-piece", "unitQuantity": 1, "stockQuantity": 3, "optionValues": []}
status, body = s.post("/admin/products", {"name": "E2E staff product", "variants": [variant]})
t.eq(status, 201, "staff creates a product with a variant")
pid = body["id"]
detail = s.get(f"/admin/products/{pid}")[1]["product"]
v = detail["variants"][0]
t.eq(s.put(f"/admin/products/{pid}", {"name": "E2E staff product", "variants": [{**variant, "id": v["id"], "price": 60}]})[0], 200, "staff edits a variant")
t.eq(adjust(s, "received", [(v["id"], 2)])[0], 200, "staff adjusts variant stock")
t.eq(s.get(f"/admin/variants?q=E2E-ROLE")[1]["total"], 1, "staff searches variants")
t.eq(s.delete(f"/admin/products/{pid}")[0], 403, "staff cannot delete a product")
t.eq(o.delete(f"/admin/products/{pid}")[0], 200, "owner deletes it")
t.eq(o.delete(f"/admin/settings/options/{oid}")[0], 200, "owner deletes the option")
t.eq(o.delete(f"/admin/settings/units/{uid}")[0], 200, "owner deletes the unit")
t.done()
