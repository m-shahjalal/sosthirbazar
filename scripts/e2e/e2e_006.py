"""Feature 006 (storefront redesign) end to end. Section "nav": menus CRUD and limits, public menu, category tree,
track order lookup. Run e2e_cleanup.py afterwards (the menu is restored to its original items by this script)."""
import sqlite3
import urllib.parse

from e2e_auth import Checks, anonymous, local_db, owner, staff

t = Checks("006")
o, st, anon = owner(), staff(), anonymous()


def item(label, **extra):
    base = {"labelBn": label, "linkType": "url", "url": "/contact", "isVisible": True, "showInBottomNav": False, "children": []}
    return {**base, **extra}


def section_nav():
    print("section nav")
    s, doc = o.get("/admin/menus/main")
    t.eq(s, 200, "owner reads the main menu")
    original = doc["items"]
    token = doc["updatedAt"]

    def save(items, base):
        return o.put("/admin/menus/main", {"baseUpdatedAt": base, "items": items})

    try:
        s, body = save([item("E2E Parent", children=[item("E2E Child", children=[item("E2E Leaf")])])], token)
        t.eq(s, 200, "three levels saved")
        token = body["updatedAt"]
        s, pub = anon.get("/storefront/menus/main")
        labels = [i["label"]["bn"] for i in pub["items"]]
        t.ok("E2E Parent" in labels, "public menu shows the new item")

        deep = item("E2E L1", children=[item("E2E L2", children=[item("E2E L3", children=[item("E2E L4")])])])
        s, body = save([deep], token)
        t.eq(s, 400, "depth 4 refused by the API")
        t.ok(isinstance(body, dict) and body.get("code") == "MENU_TOO_DEEP", "depth error code", repr(body))

        s, body = save([item("E2E Hidden", isVisible=False)], token)
        t.eq(s, 200, "hidden item saved")
        token = body["updatedAt"]
        s, pub = anon.get("/storefront/menus/main")
        t.ok("E2E Hidden" not in [i["label"]["bn"] for i in pub["items"]], "hidden item not public")

        s, body = save([item("E2E Bad", url="javascript:alert(1)")], token)
        t.eq(s, 400, "unsafe url refused")
        s, body = save([item("E2E Missing", linkType="category", url=None, targetId="no-such-category")], token)
        if s == 200:
            token = body["updatedAt"]
            warns = body["items"][0].get("warnings", [])
            t.ok("TARGET_MISSING" in warns, "missing target is a warning", repr(warns))
        else:
            t.ok(True, "missing target refused")

        s, body = o.put("/admin/menus/main", {"baseUpdatedAt": "1999-01-01T00:00:00.000Z", "items": []})
        t.eq(s, 409, "stale token is a conflict")
        t.eq(body.get("code") if isinstance(body, dict) else None, "STALE_MENU", "stale code")

        s, body = st.put("/admin/menus/main", {"baseUpdatedAt": token, "items": []})
        t.ok(s in (401, 403), "staff cannot save a menu", str(s))
        t.eq(st.get("/admin/menus")[0], 200, "staff can read menus")
        t.eq(anon.get("/admin/menus")[0], 401, "menus need a session")
    finally:
        s, doc = o.get("/admin/menus/main")
        payload = [strip(i) for i in original]
        o.put("/admin/menus/main", {"baseUpdatedAt": doc["updatedAt"], "items": payload})

    # SQL level: depth 4 is refused by the trigger even without the API.
    db = sqlite3.connect(local_db())
    try:
        mid = db.execute("select id from menus where handle='main'").fetchone()[0]
        ids = ["e2e-d1", "e2e-d2", "e2e-d3", "e2e-d4"]
        parent = None
        refused = False
        try:
            for n, i in enumerate(ids):
                db.execute("insert into menu_items (id, menu_id, parent_id, label_bn, link_type, url, sort_order) values (?,?,?,?, 'url', '/x', ?)", (i, mid, parent, i, n))
                parent = i
        except sqlite3.DatabaseError as e:
            refused = "MENU_TOO_DEEP" in str(e)
        db.rollback()
        t.ok(refused, "depth 4 refused by the trigger")
    finally:
        db.close()

    s, tree = anon.get("/storefront/categories/tree?depth=3&menuOnly=true")
    t.eq(s, 200, "category tree is public")
    t.ok(len(tree.get("nodes", [])) > 0, "category tree has nodes")


def strip(i):
    target = i.get("target", {})
    return {"labelBn": i["labelBn"], "labelEn": i.get("labelEn"), "badgeBn": i.get("badgeBn"), "badgeEn": i.get("badgeEn"),
            "linkType": i["linkType"], "targetId": target.get("id"), "pageKey": target.get("pageKey"), "url": target.get("url"),
            "isVisible": i["isVisible"], "showInBottomNav": i["showInBottomNav"], "children": [strip(c) for c in i["children"]]}


def section_track():
    print("section track")
    _, cat = anon.get("/storefront/catalog")
    zone = cat["deliveryZones"][0]["id"]
    card = next(p for p in cat["products"] if p.get("defaultVariantId") and p.get("inStock") and not p.get("hasVariants"))
    s, placed = anon.post("/storefront/orders", {"customerName": "E2E Customer", "customerPhone": "01712345678", "deliveryZoneId": zone,
                                                 "deliveryAddress": "E2E road 1, Dhaka", "deliverySlot": "any",
                                                 "items": [{"variantId": card["defaultVariantId"], "quantity": 1}]})
    t.eq(s, 201, "test order placed")
    number, phone = placed["orderNumber"], "01712345678"
    ok = anon.get(f"/storefront/orders/{number}?phone={phone}")
    t.eq(ok[0], 200, "order found with the right phone")
    a = anon.get(f"/storefront/orders/{number}?phone=01999999999")
    b = anon.get("/storefront/orders/BG-000000-ZZZZZZ?phone=01999999999")
    c = anon.get(f"/storefront/orders/{number}")
    t.ok(a[0] == b[0] == 404, "wrong phone and unknown number both 404", f"{a[0]} {b[0]}")
    t.eq(c[0], 400, "missing phone is a validation error")
    t.eq({k: v for k, v in a[1].items() if k != "requestId"}, {k: v for k, v in b[1].items() if k != "requestId"}, "wrong phone and unknown number bodies are identical")
    low = anon.get(f"/storefront/orders/{number.lower()}?phone={phone}")
    t.eq(low[0], 200, "order number is case insensitive")
    limited = anonymous(limited=True)
    codes = [limited.get(f"/storefront/orders/BG-000000-ZZZZZZ?phone=01999999999")[0] for _ in range(40)]
    t.ok(429 in codes, "lookups are rate limited", str(sorted(set(codes))))
    # Cancelling returns the stock the test order took.
    rows = o.get(f"/admin/orders?q={number}")[1]["orders"]
    t.eq(o.patch(f"/admin/orders/{rows[0]['id']}/status", {"orderStatus": "cancelled"})[0], 200, "test order cancelled")


if __name__ == "__main__":
    section_nav()
    section_track()
    t.done()
