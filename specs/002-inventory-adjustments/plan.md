# Implementation Plan: Inventory adjustments

**Branch**: `002-inventory-adjustments` | **Date**: 2026-12-03 | **Spec**: [spec.md](spec.md)

## Summary

Add `low_stock_threshold` to `variants` and `actor_user_id` to `stock_movements`; replace 001's `PATCH /admin/variants/{id}/stock` (no required reason, no note, no actor) with `POST /admin/inventory/adjustments` (single and bulk, atomic); add a bulk Inventory page under Products with a barcode scan field and low-stock filters; replace 001's detail-page StockCard with a per-variant On hand list and an Adjust dialog; move the stock level SQL from a hard-coded 10 to the per-variant threshold.

## Reconciliation with the shipped 001 code (read before implementing)

| Plan assumed | 001 actually has | Decision |
| --- | --- | --- |
| Table `variants` | `variants` (`schema/variant.schema.ts`), stock column `stock_quantity`, CHECK `stock_quantity >= 0 OR continue_selling = 1` | Same name. Negative stock is legal for continue-selling variants, so the guard is that CHECK, not "never negative". |
| +/- buttons on the list | Already gone. The list has a header "Stock in" button opening `ReceiveStockDialog` (variant search, quantity, reason fixed to `received`, calls `PATCH /admin/variants/:id/stock`) | Remove the dialog and its `loadVariantOptions`; the header action becomes a link to the Inventory page. |
| New adjust endpoint | `PATCH /admin/variants/{id}/stock` with `{delta, reason}` (reason defaults to `correction`, no note) and `GET /admin/products/{id}/stock-movements?variantId` | Replace the PATCH with `POST /admin/inventory/adjustments`; keep the movements GET and add `actorName`. No new `/variants/:id/movements`. |
| Barcode lookup endpoint | `GET /admin/variants?barcode=` already exists (exact match) | Add `GET /admin/inventory/lookup` returning the Inventory row shape (adds level, threshold); keep the old query working. |
| `PATCH /admin/variants/:id` for threshold | No such route; variants are edited through `PUT /admin/products/{id}` | Threshold is a variant field of the product body (`lowStockThreshold`, optional, kept when omitted) edited in the variant details of the variants editor. |
| Detail page | `StockCard` (aside: variant select, free delta text, reason select) and `StockHistoryCard` | Replace `StockCard` with a card listing each active variant, On hand, level and an Adjust button; the dialog has change or counted mode, reason and note. |
| Permissions | `requiredFor` maps `products` and `stock`; `/admin/variants` and `/admin/inventory` fall through to "any signed-in user" | Add `variants` and `inventory` to the `product` segment. |
| Level | `stockLevelSql(total)` on the product total with limit 10 (`lowStockLimit`); dashboard counts products with the same literal 10 | Per-variant level from the threshold. A product's level is the worst level of its active variants (out, then low, then in). Dashboard counts variants. |
| Product list summary | `low` and `out` count products | Count variants, matching the spec. |

Deviation from the spec text: US3 said a product matches the low filter when any variant is low or out. The list facet is single valued per product (worst variant), so `low` means "worst variant is low" and `out` "has an out variant". The Inventory page is per variant, so its facets are exact.

## Technical Context

Same stack as 001. Storage D1. Testing Vitest plus browser E2E. Performance goal: bulk save of 100 variants in one batch under 1 s locally. 001 has landed (variants exist).

## Constitution Check

| Principle | Result |
| --- | --- |
| I | `low_stock_threshold` is a base fact; level is derived. `actor_user_id` is a base fact. PASS |
| IV | Single and bulk adjustments are one batch; each statement is one `json_each` ledger insert and one `UPDATE ... FROM` per batch, guarded by the existing `CHECK (stock_quantity >= 0 OR continue_selling = 1)`, which aborts the whole batch; reason rules stay in the existing CHECK; counts write the delta in SQL from the current stock. PASS |
| V | Inventory list uses `?page&pageSize&sort&q&stock&category&status`, returns `{rows,total,all,facets}`. PASS |
| VI | Permission `product.write` for adjust, `product.read` for list; add `inventory` and `variants` path segments mapping to `product` in `requiredFor`. PASS |
| VII | New namespace `admin.inventory` bn + en, reason labels reuse `admin.productForm.reasons`. PASS |
| VIII | Inventory table uses `@sosthirbazar/ui` table, `NumberInput` and form; if the cell needs more than `NumberInput` in a `Table` row (as the variants editor already does), it is added to `packages/ui` with a test. PASS |
| XI | One small generated migration (two ADD COLUMN; the CHECK on the threshold is added with the column). PASS |

## Project Structure

```text
specs/002-inventory-adjustments/ spec.md plan.md data-model.md tasks.md contracts/api.md

apps/api/migrations/<ts>_inventory_adjustments.sql
apps/api/src/database/schema/variant.schema.ts          # + lowStockThreshold, CHECK >= 0
apps/api/src/database/schema/stock-movement.schema.ts   # + actorUserId (FK user SET NULL)
apps/api/src/lib/variants.ts                            # stockLevel uses threshold
apps/api/src/lib/stock.ts                               # adjustment builder: batch statements, sign rules
apps/api/src/modules/admin/inventory.ts                 # new: GET /admin/inventory, /lookup, POST /adjustments
apps/api/src/modules/admin/products.ts                  # drop PATCH stock; movements add actor; level SQL; lowStockThreshold in the variant body
apps/api/src/modules/admin/index.ts                     # dashboard low/out count variants
apps/api/src/auth/permissions.ts                        # requiredFor: "inventory" -> product
apps/api/src/database/README.md                         # stock_movements row, audit
apps/web/src/routes/products.inventory.tsx          # new Inventory page (route /products/inventory, nav child of Products)
apps/web/src/routes/products.index.tsx                  # remove the receive dialog; link to Inventory
apps/web/src/routes/products.$productId.tsx             # per-variant On hand, Adjust dialog, history, threshold
apps/web/src/lib/stock.ts                               # drop lowStockLimit constant, use API level
apps/web/src/components/inventory/ (adjust dialog)
packages/i18n/src/messages/admin.ts                     # bn + en
```

## Barcode scan

Keyboard-wedge scanner: a focused input on the Inventory page, Enter submits, the page calls the lookup endpoint (or finds the row in the loaded page), highlights it and focuses its counted cell. No camera scanning. Barcode is also part of `q`.

## Phases

1. Migration and schema (threshold default 10, nullable actor).
2. API: adjustment builder with sign rules and tests; single and bulk endpoints; inventory list; summary counts by threshold; history includes actor.
3. Admin UI: remove +/- and dialog; detail Adjust; Inventory page; low filter.
4. E2E and docs: stock race test (two parallel adjustments), reconciliation, bn/en screenshots.

## Complexity Tracking

None.
