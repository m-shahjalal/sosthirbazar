-- Restores objects that the squashed baseline (20261203132123_gorgeous_mongoose.sql) left out,
-- because drizzle-kit does not generate them: the products_fts search index with its sync
-- triggers, and the hand-written guard triggers. Definitions are copied verbatim from the
-- database the earlier migrations produced. Safe on a fresh database only (no IF NOT EXISTS
-- on purpose: a database that already has them was not built from the squashed baseline).
CREATE VIRTUAL TABLE products_fts USING fts5(product_id UNINDEXED, name, codes, category_name, tokenize = 'unicode61');
--> statement-breakpoint
CREATE TRIGGER discounts_limit_not_below_uses BEFORE UPDATE OF usage_limit ON discounts
WHEN NEW.usage_limit IS NOT NULL AND (SELECT count(*) FROM orders WHERE discount_id = NEW.id) > NEW.usage_limit
BEGIN
  SELECT RAISE(ABORT, 'usage limit is below the number of orders that used the code');
END;
--> statement-breakpoint
CREATE TRIGGER order_events_confirm_requires_payment BEFORE INSERT ON order_events
WHEN NEW.to_status = 'confirmed' AND EXISTS (
  SELECT 1 FROM payments p WHERE p.order_id = NEW.order_id AND p.kind = 'charge' AND p.status = 'pending' AND p.provider IN (SELECT code FROM payment_methods WHERE kind = 'manual')
)
BEGIN
  SELECT RAISE(ABORT, 'PAYMENT_UNVERIFIED');
END;
--> statement-breakpoint
CREATE TRIGGER order_return_items_quantity_check BEFORE INSERT ON order_return_items
WHEN NEW.quantity + coalesce((SELECT sum(quantity) FROM order_return_items WHERE order_item_id = NEW.order_item_id), 0)
  > (SELECT quantity FROM order_items WHERE id = NEW.order_item_id)
BEGIN
  SELECT RAISE(ABORT, 'returned quantity exceeds the quantity sold');
END;
--> statement-breakpoint
CREATE TRIGGER orders_discount_limit_insert BEFORE INSERT ON orders
WHEN NEW.discount_id IS NOT NULL
  AND (SELECT usage_limit FROM discounts WHERE id = NEW.discount_id) IS NOT NULL
  AND (SELECT count(*) FROM orders WHERE discount_id = NEW.discount_id) >= (SELECT usage_limit FROM discounts WHERE id = NEW.discount_id)
BEGIN
  SELECT RAISE(ABORT, 'discount usage limit reached');
END;
--> statement-breakpoint
CREATE TRIGGER orders_discount_limit_update BEFORE UPDATE OF discount_id ON orders
WHEN NEW.discount_id IS NOT NULL AND NEW.discount_id IS NOT OLD.discount_id
  AND (SELECT usage_limit FROM discounts WHERE id = NEW.discount_id) IS NOT NULL
  AND (SELECT count(*) FROM orders WHERE discount_id = NEW.discount_id) >= (SELECT usage_limit FROM discounts WHERE id = NEW.discount_id)
BEGIN
  SELECT RAISE(ABORT, 'discount usage limit reached');
END;
--> statement-breakpoint
CREATE TRIGGER product_options_in_use BEFORE DELETE ON product_options
WHEN EXISTS (SELECT 1 FROM products WHERE id = OLD.product_id)
  AND EXISTS (
    SELECT 1 FROM variant_option_values vov JOIN variants v ON v.id = vov.variant_id
    WHERE v.product_id = OLD.product_id AND vov.option_id = OLD.option_id)
BEGIN
  SELECT RAISE(ABORT, 'variants still use this option');
END;
--> statement-breakpoint
CREATE TRIGGER products_fts_category AFTER UPDATE OF name ON categories BEGIN
  UPDATE products_fts SET category_name = new.name
  WHERE product_id IN (SELECT id FROM products WHERE category_id = new.id);
END;
--> statement-breakpoint
CREATE TRIGGER products_fts_delete AFTER DELETE ON products BEGIN
  DELETE FROM products_fts WHERE product_id = old.id;
END;
--> statement-breakpoint
CREATE TRIGGER products_fts_insert AFTER INSERT ON products BEGIN
  INSERT INTO products_fts (product_id, name, codes, category_name)
  VALUES (new.id, new.name, '', (SELECT name FROM categories WHERE id = new.category_id));
END;
--> statement-breakpoint
CREATE TRIGGER products_fts_update AFTER UPDATE OF name, category_id ON products BEGIN
  UPDATE products_fts SET name = new.name, category_name = (SELECT name FROM categories WHERE id = new.category_id)
  WHERE product_id = old.id;
END;
--> statement-breakpoint
CREATE TRIGGER variant_option_values_product_option_check BEFORE INSERT ON variant_option_values
WHEN NOT EXISTS (
  SELECT 1 FROM variants v JOIN product_options po ON po.product_id = v.product_id
  WHERE v.id = NEW.variant_id AND po.option_id = NEW.option_id)
BEGIN
  SELECT RAISE(ABORT, 'the product does not use this option');
END;
--> statement-breakpoint
CREATE TRIGGER variants_fts_delete AFTER DELETE ON variants BEGIN
  UPDATE products_fts SET codes = coalesce((SELECT group_concat(sku || ' ' || coalesce(barcode, ''), ' ') FROM variants WHERE product_id = old.product_id), '')
  WHERE product_id = old.product_id;
END;
--> statement-breakpoint
CREATE TRIGGER variants_fts_insert AFTER INSERT ON variants BEGIN
  UPDATE products_fts SET codes = coalesce((SELECT group_concat(sku || ' ' || coalesce(barcode, ''), ' ') FROM variants WHERE product_id = new.product_id), '')
  WHERE product_id = new.product_id;
END;
--> statement-breakpoint
CREATE TRIGGER variants_fts_update AFTER UPDATE OF sku, barcode ON variants BEGIN
  UPDATE products_fts SET codes = coalesce((SELECT group_concat(sku || ' ' || coalesce(barcode, ''), ' ') FROM variants WHERE product_id = new.product_id), '')
  WHERE product_id = new.product_id;
END;
--> statement-breakpoint
CREATE TRIGGER variants_keep_one BEFORE DELETE ON variants
WHEN EXISTS (SELECT 1 FROM products WHERE id = OLD.product_id)
  AND (SELECT count(*) FROM variants WHERE product_id = OLD.product_id) <= 1
BEGIN
  SELECT RAISE(ABORT, 'a product keeps at least one variant');
END;
--> statement-breakpoint
CREATE TRIGGER variants_unique_combination AFTER INSERT ON variant_option_values
WHEN EXISTS (
  SELECT 1 FROM variants v2
  WHERE v2.product_id = (SELECT product_id FROM variants WHERE id = NEW.variant_id)
    AND v2.id <> NEW.variant_id
    AND (SELECT count(*) FROM variant_option_values a WHERE a.variant_id = NEW.variant_id)
      = (SELECT count(*) FROM variant_option_values b WHERE b.variant_id = v2.id)
    AND NOT EXISTS (
      SELECT 1 FROM variant_option_values a WHERE a.variant_id = NEW.variant_id AND NOT EXISTS (
        SELECT 1 FROM variant_option_values b
        WHERE b.variant_id = v2.id AND b.option_id = a.option_id AND b.option_value_id = a.option_value_id)))
BEGIN
  SELECT RAISE(ABORT, 'another variant of this product has the same option values');
END;
--> statement-breakpoint
INSERT INTO products_fts (product_id, name, codes, category_name)
SELECT p.id, p.name,
  coalesce((SELECT group_concat(v.sku || ' ' || coalesce(v.barcode, ''), ' ') FROM variants v WHERE v.product_id = p.id), ''),
  (SELECT c.name FROM categories c WHERE c.id = p.category_id)
FROM products p;
