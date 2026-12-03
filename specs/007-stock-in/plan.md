# Implementation Plan: Stock in

**Branch**: `007-stock-in` | **Date**: 2026-12-04 | **Spec**: [spec.md](spec.md)

## Summary
No schema change. One endpoint `POST /admin/inventory/stock-in` and one web page. An earlier version of this feature (purchase orders, suppliers, receipts, a bulk-edit Inventory page) was dropped as too complex; its migration `20261203185953_purchase_orders` was deleted, never shipped.

## Data model
Unchanged. Rows go to `stock_movements` with reason `received`; `variants.stock_quantity` and, when a cost is given, `variants.cost_price` are updated in the same D1 batch (`adjustmentStatements` plus `stockInCostStatement` in `lib/stock.ts`).

## API
`POST /admin/inventory/stock-in` `{ note?, items: [{ variantId, quantity >= 1, unitCost? }] }` returns `{ items: [{ variantId, onHand, delta }] }`. 400 for a bad shape or duplicate variant, 404 for an unknown variant. Permission `product.write` through the `/inventory` path segment (no new resources).

## Web
- Route `/products/stock-in` (`routes/products.stock-in.tsx`), `components/inventory/stock-in-scan-field.tsx` (scan/search field), `lib/stock-in.ts` (draft storage, paste parser; unit tested).
- `components/inventory/stock-actions.tsx`: Stock in, Inventory, Adjust stock buttons for the Products list header; `StockInButton` also on the Inventory page.
- Sidebar: Products without children (`components/app-shell.tsx`, `can={canSee}` kept).
- i18n: `admin.inventory.si*` keys (bn and en).

## Local database
Developers who applied the dropped migration: `scripts` not needed in the repo; the tables were dropped and `stock_movements` rebuilt without `receipt_item_id` by hand, and the `d1_migrations` row removed. A fresh `wrangler d1 migrations apply --local` ends at `20261203144259_storefront_redesign`.

## Tests
`apps/web/src/lib/stock-in.test.ts`; existing `apps/api/src/lib/stock.test.ts`; E2E in the browser (screens in `screens/`).
