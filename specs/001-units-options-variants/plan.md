# Implementation Plan: Units, options and variants

**Branch**: `001-units-options-variants` | **Date**: 2026-12-03 | **Spec**: [spec.md](spec.md)

## Summary

Introduce `units`, `options`, `option_values`, `product_options`, `variants` and `variant_option_values`. Move SKU, barcode, price, compare-at price, cost price, unit and stock off `products` onto `variants`. Re-point `stock_movements` and `order_items` at the variant. Add Settings > Units and Settings > Options, a variants editor in the product form, a variant picker on the storefront, and per-variant cart and order lines. One data migration converts every product to a default variant.

## Technical Context

**Language/Version**: TypeScript, Node 22, Cloudflare Workers
**Primary Dependencies**: Hono + @hono/zod-openapi, Drizzle ORM, Better Auth, TanStack Start (admin), Next.js (storefront), @sosthirbazar/ui, @sosthirbazar/i18n, @sosthirbazar/contracts
**Storage**: Cloudflare D1 (SQLite), migrations in `apps/api/migrations`
**Testing**: Vitest (API rules, contracts, ui), end-to-end pass in a browser against local wrangler D1 (constitution X)
**Target Platform**: Workers + browsers (admin desktop first, storefront mobile first)
**Project Type**: pnpm/turbo monorepo with three apps and shared packages
**Performance Goals**: product list and storefront catalog stay one query each (variants aggregated in SQL); p95 under 300 ms locally for 2k products
**Constraints**: D1 batch is the only transaction; a table rebuild must use the copy-to-backup pattern; no em dashes
**Scale/Scope**: about 1-5k products, up to 100 variants each

## Constitution Check

| Principle | Result |
| --- | --- |
| I Normalised | Variant title is derived (join of option values), not stored. `products.stock_quantity` moves to `variants.stock_quantity` and stays the one documented redundancy (ledger sum), now per variant; README rows updated. Snapshot `variant_title` on `order_items` is a sale fact. PASS |
| II Money | Variant prices are paisa, taka at the boundary. PASS |
| IV D1 batch | Product + variants + options write is one batch; triggers keep "at least one variant" and "one value per product option". PASS |
| V List contract | Admin products list keeps the contract; new facet `stock`, search over variant SKU and barcode. Units and options lists are small, same contract. PASS |
| VI Permissions | No new resource: `settings` for units/options, `product` for variants. Add `/settings/units` and `/settings/options` to the existing `settings` segment (already covered). PASS |
| VII i18n | Admin `admin.settings.units`, `admin.settings.options`, `admin.products.variants` namespaces in bn and en; storefront strings likewise. PASS |
| XI Migrations | Two migrations: schema + backfill with guards, via copy-to-backup. PASS |

## Project Structure

### Documentation

```text
specs/001-units-options-variants/
  spec.md  plan.md  data-model.md  tasks.md
  contracts/api.md
```

### Source Code

```text
apps/api/
  migrations/<ts>_units_options_variants.sql        # generated, then hand rewritten as copy-to-backup
  migrations/<ts>_variants_backfill.sql             # data migration with guard inserts (hand written, same release)
  src/database/schema/unit.schema.ts                # units
  src/database/schema/option.schema.ts              # options, option_values, product_options
  src/database/schema/attribute.schema.ts           # attributes, attribute_values, product_attribute_values
  src/database/schema/variant.schema.ts             # variants, variant_option_values
  src/database/schema/product.schema.ts             # drop moved columns, keep unitTypes export only if still used
  src/database/schema/stock-movement.schema.ts      # product_id -> variant_id
  src/database/schema/order.schema.ts               # order_items: variant_id, variant_title, unique(order_id, variant_id)
  src/database/schema/index.ts                      # export new files
  src/lib/units.ts                                  # formatUnitLabel(quantity, unit), conversion helpers
  src/lib/variants.ts                               # variantTitleSql, stockLevel SQL, price range SQL
  src/modules/admin/index.ts                        # products, settings/units, settings/options, stock routes
  src/modules/storefront/index.ts                   # catalog, product detail, order placement, validate
  src/auth/permissions.ts                           # requiredFor: no change expected; confirm
  src/database/README.md                            # tables, normal-form rows, redundancy, audit queries
apps/web/
  src/routes/settings.units.tsx, settings.options.tsx, settings.attributes.tsx   # new
  src/routes/settings.index.tsx, settings.tsx           # nav entries
  src/routes/products.$productId.tsx, products.new.tsx  # variants editor
  src/routes/products.index.tsx                         # price range, stock total, variant search
  src/components/variants/ (editor, option picker, row)
apps/storefront/
  lib/storefront-api.ts, lib/cart-context.tsx           # variant lines, cart migration
  components/ProductDetailClient.tsx, ProductCard.tsx, CartDrawer.tsx, CheckoutClient.tsx, StorefrontClient.tsx
  app/product/[slug]/page.tsx, app/orders/[orderNumber]/page.tsx, data/catalog.ts
packages/i18n/src/messages/admin.ts (bn + en), storefront messages
```

**Structure Decision**: keep the existing monorepo; add three schema files; no new package.

## Phases

1. **Schema and migration** (blocking): new tables, rebuild `products`, `stock_movements`, `order_items`, recreate `products_fts` triggers over `variants`, backfill default variants (variant id = new uuid; opening ledger preserved), guard inserts: every product maps to a known unit, ledger sum equals stock, no duplicate SKU. Verify on a copy of real data; `drizzle-kit generate` reports no changes.
2. **API**: units and options CRUD; product create/update/get with variants (one batch); stock routes per variant; storefront catalog and detail with variants; order placement per variant with the same stock and discount rules; diagnose failure per variant.
3. **Admin UI**: Settings > Units, Settings > Options, variants editor, product list changes, order detail variant title.
4. **Storefront**: variant picker, cart migration, checkout, order page.
5. **E2E and docs**: browser walkthrough in bn and en, README update, audit queries.

## Risks

- Table rebuild of `products` with many children: mitigated by the README pattern and guards; rehearse on a backup copy.
- Cart and external links: product URLs stay `/product/<slug>`; `?variant=<id>` is optional.
- Order history: existing lines get `variant_title = NULL` and display the unit label as before.

## Complexity Tracking

None expected.

## Additions from decisions.md

- Attributes: new tables and Settings > Attributes page; product form gets an attributes card; storefront catalog API returns filter facets (`attributes: [{id, name, values: [{id, label, count}]}]`) and accepts `?attr=<attrId>:<valueId>,...`; `StorefrontClient.tsx` renders filters.
- Cost per item moves to variants; `order_items.unit_cost` snapshot is written at placement from `variants.cost_price`.
- `approximate_weight` flag: shown by `ProductDetailClient.tsx`, `CartDrawer.tsx`, order page; no pricing effect.
- `continue_selling`: placement skips the stock shortage check for such variants; `variants` CHECK relaxed as in data-model; `diagnoseOrderFailure` ignores them; storefront shows "out of stock" only when stock <= 0 and the flag is off.
- Whole-number quantities: Zod `z.number().int().min(1)` on order items (already true), cart UI steppers whole.
- Constitution check: attributes keep 3NF; the relaxed stock CHECK is documented in the README redundancy table.
- Variant image: `variants.image_id` (see data-model); product form lets the admin pick from the product images per variant row; `ProductDetailClient.tsx` swaps the gallery image on variant change; `product_images` deletion clears references in the same batch.
