# Data Model: Units, options and variants

All money is INTEGER paisa; ids are text UUIDs; timestamps default to the ISO UTC `strftime` default.

## New tables

### units
| Column | Type | Rules |
| --- | --- | --- |
| id | text PK | |
| dimension | text | CHECK in (weight, volume, count) |
| code | text unique | lower case slug, e.g. `kg` |
| name_bn, name_en | text not null | |
| symbol_bn, symbol_en | text not null | |
| factor | integer not null | CHECK > 0; value in the dimension base unit (g=1, kg=1000, ml=1, litre=1000, piece=1, dozen=12) |
| status | text | CHECK in (active, inactive) |
| sort_order | integer | |

Exactly one base per dimension: partial unique index on `(dimension) WHERE factor = 1`. 3NF: `id -> all`; `code -> id`; nothing depends on `dimension` except through id.

### options
`id`, `name_bn`, `name_en` (unique on lower(name_en)), `sort_order`.

### option_values
`id`, `option_id` (FK cascade-restrict: RESTRICT while variants use it), `label_bn`, `label_en`, `sort_order`; unique `(option_id, id)` (target of composite FK); unique `(option_id, lower(label_en))`.

### product_options
`product_id` (FK products CASCADE), `option_id` (FK options RESTRICT), `position` integer 0-2; PK `(product_id, option_id)`; unique `(product_id, position)`.

### variants
| Column | Type | Rules |
| --- | --- | --- |
| id | text PK | |
| product_id | text FK products CASCADE | index `(product_id, position)` |
| sku | text unique not null | |
| barcode | text unique | |
| price | integer not null | CHECK >= 0 |
| compare_at_price | integer | CHECK null or >= price |
| cost_price | integer | CHECK null or >= 0 |
| unit_id | text FK units RESTRICT | |
| unit_quantity | real not null | CHECK > 0 (e.g. 500 with unit g) |
| stock_quantity | integer not null default 0 | CHECK `stock_quantity >= 0 OR continue_selling = 1`; deliberate redundancy of `sum(stock_movements.delta)` per variant |
| continue_selling | integer (bool) not null default 0 | when 1 the variant may be ordered at 0 stock (backorder) |
| approximate_weight | integer (bool) not null default 0 | pack is sold at a fixed price with an approximate weight (fish, meat); display flag only |
| status | text | CHECK in (active, archived); archived instead of deleted when orders exist |
| position | integer | lowest position is the default variant |
| created_at, updated_at | text | |

### variant_option_values
`variant_id` (FK variants CASCADE), `option_id`, `option_value_id`; PK `(variant_id, option_id)`; composite FK `(option_id, option_value_id)` to `option_values(option_id, id)` RESTRICT. Trigger `variant_option_values_product_option_check` aborts when the variant's product does not use `option_id`. Trigger `variants_unique_combination` aborts a second variant of the product with the same set of values (checked in the API batch and audited).

## Changed tables

- **products**: drop `sku`, `barcode`, `price`, `compare_at_price`, `cost_price`, `unit_type`, `unit_value`, `stock_quantity`. Keep name, description, category, flags, status. `products_fts` indexes name, category name and, via triggers on `variants`, all variant SKUs (aggregated text).
- **stock_movements**: `product_id` replaced by `variant_id` (FK variants CASCADE); index `(variant_id, created_at)`; reason rules check unchanged.
- **order_items**: `product_id` removed (derivable from `variant_id`); add `variant_id` (FK variants RESTRICT, not null), `variant_title` text null (snapshot); unique `(order_id, variant_id)`; `product_name`, `unit_label`, `unit_price` stay as snapshots.
- Trigger `variants_keep_one` aborts DELETE of the last variant of a product that still exists.

## Derived (not stored)

- Variant title: ordered `option_values.label_*` joined with " / " through `variant_option_values`.
- Unit label: `unit_quantity` + `units.symbol_*`.
- Product price range, total stock, stock level: aggregates over variants.
- Base quantity of a variant: `unit_quantity * units.factor`.

## Migration mapping

| Old | New |
| --- | --- |
| products.sku, barcode, price, compare_at_price, cost_price, stock_quantity | variants (same values, one row, position 0) |
| products.unit_type | units.code: kg, g, liter -> litre, ml, piece, pack (seeded) |
| products.unit_value | variants.unit_quantity |
| stock_movements.product_id | variants.id of that product's default variant |
| order_items.product_id | variant_id of the default variant; variant_title NULL |

Guards (abort with `CHECK (ok = 0)` inserts): unmapped unit_type, duplicate SKU, ledger sum different from stock, order line without a variant.

## Audit queries (must return no rows)

- Products without variant: `select id from products p where not exists (select 1 from variants v where v.product_id = p.id)`
- Stock vs ledger per variant (README query with `variant_id`).
- Variant values from an option the product does not use.

## Attributes (storefront filters), separate from options

- **attributes**: `id`, `name_bn`, `name_en`, `is_filter` bool default 0, `sort_order`; unique lower(name_en).
- **attribute_values**: `id`, `attribute_id` FK RESTRICT, `label_bn`, `label_en`, `sort_order`; unique `(attribute_id, id)` and `(attribute_id, lower(label_en))`.
- **product_attribute_values**: `product_id` FK products CASCADE, `attribute_id`, `attribute_value_id`; PK `(product_id, attribute_id)` (one value per attribute); composite FK `(attribute_id, attribute_value_id)` to `attribute_values(attribute_id, id)` RESTRICT.
- 3NF: each row depends on its key only; attribute names are never copied onto products. Storefront filter counts are derived aggregates over published products.

## order_items additions

- `unit_cost integer null CHECK (unit_cost IS NULL OR unit_cost >= 0)`: cost per item snapshotted at sale time (sale fact, not a copy of `variants.cost_price`, because cost changes later). Used by the gross profit report in 004. Migrated lines get the product cost when known, else NULL.

## Locations later (design note)

One location in the MVP. `variants.stock_quantity` and `stock_movements.variant_id` stay as is. Adding locations later means a new `locations` table, an `inventory_levels(variant_id, location_id, quantity)` table that replaces the column, and a `location_id` on `stock_movements`; orders and the ledger semantics do not change.

## Order quantities

`order_items.quantity` stays an INTEGER (whole numbers only); `variants.unit_quantity` is the pack content (real), never an order quantity.

## Variant image

`variants.image_id text null` references `product_images(id)` ON DELETE SET NULL. The image must belong to the variant's product: add unique index `uq_product_images_id_product (id, product_id)` on `product_images` and make the FK composite `(image_id, product_id) -> product_images(id, product_id)` (SET NULL on `image_id` only is not expressible, so deleting an image used by a variant is refused with RESTRICT and the API clears the variant's `image_id` in the same batch first). Derived: the image shown is `coalesce(variant image, primary image)`.
