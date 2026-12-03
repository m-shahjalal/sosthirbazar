"""Removes every row the e2e scripts create (names and codes start with E2E / e2e), straight from the local D1 file.
    python3 e2e_cleanup.py [--users]     # --users also deletes the e2e owner and staff accounts and their sessions
"""
import glob
import sqlite3
import sys

f = glob.glob("/Users/shahjalal/workspace/sosthirbazar/apps/api/.wrangler/state/v3/d1/miniflare-D1DatabaseObject/9ba2*.sqlite")[0]
c = sqlite3.connect(f, timeout=30)
c.execute("pragma foreign_keys=on")
c.execute("pragma defer_foreign_keys=on")
q = lambda sql, *a: c.execute(sql, a)
orders = "(select id from orders where customer_name like 'E2E%')"
q(f"delete from payments where order_id in {orders}")
q(f"delete from order_return_items where return_id in (select id from order_returns where order_id in {orders})")
q(f"delete from order_returns where order_id in {orders}")
q(f"delete from idempotency_keys where order_id in {orders} or order_id is null")
q(f"delete from order_events where order_id in {orders}")
q(f"delete from stock_movements where order_id in {orders}")
q(f"delete from order_items where order_id in {orders}")
q("delete from orders where customer_name like 'E2E%'")
q("delete from customer_sessions where customer_id in (select id from customers where name like 'E2E%' or phone like '+8801799%')")
q("delete from addresses where customer_id in (select id from customers where name like 'E2E%' or phone like '+8801799%')")
q("delete from customers where name like 'E2E%' or phone like '+8801799%'")
q("delete from customer_otp_challenges")
q("delete from payment_methods where code like 'e2e%'")
q("delete from products where name like 'E2E%'")
q("delete from option_values where option_id in (select id from options where name_en like 'E2E%')")
q("delete from options where name_en like 'E2E%'")
q("delete from attribute_values where attribute_id in (select id from attributes where name_en like 'E2E%')")
q("delete from attributes where name_en like 'E2E%'")
q("delete from units where code like 'e2e%'")
q("delete from discounts where code like 'E2E%'")
q("delete from rate_limit")
q("delete from rate_limit_counters")
q("update store_profile set bin_number = null where bin_number like 'E2E%'")
if "--users" in sys.argv:
    ids = "(select id from user where email like 'e2e-%@sosthirbazar.local')"
    q(f"delete from session where user_id in {ids}")
    q(f"delete from account where user_id in {ids}")
    q(f"update order_events set actor_user_id = null where actor_user_id in {ids}")
    q("delete from user where email like 'e2e-%@sosthirbazar.local'")
c.commit()
left = {t: c.execute(f"select count(*) from {t}").fetchone()[0] for t in ("products", "variants", "orders", "order_items", "stock_movements", "payments", "payment_methods", "options", "attributes", "units")}
print("after cleanup:", left, "stock:", c.execute("select sum(stock_quantity) from variants").fetchone()[0])
print("ledger drift:", c.execute("select count(*) from variants v where stock_quantity <> coalesce((select sum(delta) from stock_movements m where m.variant_id = v.id), 0)").fetchone()[0])
print("integrity:", c.execute("pragma integrity_check").fetchone()[0], "fk:", c.execute("pragma foreign_key_check").fetchall())
