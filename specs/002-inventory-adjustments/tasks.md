# Tasks: Inventory adjustments

Prerequisite: 001 done (variants table `variants`, `PATCH /admin/variants/{id}/stock`, `StockCard`, `ReceiveStockDialog`). See the reconciliation table in plan.md.

## Phase 1: Foundation

- [X] T001 Add `lowStockThreshold` to `schema/variant.schema.ts` and `actorUserId` to `schema/stock-movement.schema.ts`
- [X] T002 `pnpm db:generate --name inventory_adjustments`; review SQL (plain ALTER ADD COLUMN, no rebuild); apply locally; `drizzle-kit check`
- [X] T003 [P] `apps/api/src/lib/stock.ts` adjustment rules (sign rules, shape, duplicates) and batch statement builder, with Vitest tests including negative refusal
- [X] T004 [P] Level SQL and `stockLevelOf(quantity, threshold)` in `lib/variants.ts` using the threshold; update README stock rows and the 3NF table

## Phase 2: US1 and US4 - single adjust, list read-only (P1)

- [X] T005 [US1] `modules/admin/inventory.ts`: POST `/admin/inventory/adjustments` with 409 shortages; remove PATCH `/variants/{id}/stock`; add `actorName` to the movements GET; `lowStockThreshold` in the product variant body; extend `AppError` details for arrays
- [X] T006 [US1] Add `inventory` and `variants` segments to `requiredFor` in `apps/api/src/auth/permissions.ts`
- [X] T007 [US4] Remove `ReceiveStockDialog` from `apps/web/src/routes/products.index.tsx` (the +/- buttons are already gone); header action links to the Inventory page; add an "Adjust stock" row action to the product detail
- [X] T008 [US1] Replace `StockCard` in `products.$productId.tsx` with the per-variant On hand list and Adjust dialog (`components/inventory/adjust-dialog.tsx`); history shows note and actor; threshold field in the variant details
- [X] T009 [US1] bn + en strings (reasons, errors, labels) in `packages/i18n/src/messages/admin.ts`

## Phase 3: US2 and US3 - bulk Inventory and low filter

- [X] T010 [US2] GET `/admin/inventory` with list contract, facets and summary
- [X] T011 [US2] `apps/web/src/routes/products.inventory.tsx` (route /products/inventory, nav child of Products) with editable counted cells, shared reason and note bar, unsaved-changes guard, nav entry
- [X] T012 [US3] Product level (worst variant) and variant summary by threshold in the products list; dashboard low/out counts use variants
- [X] T013 [P] Component gap check: `NumberInput` in a `Table` row suffices (as in the variants editor); add to `packages/ui` with a test only if a gap shows

- [X] T012a [US2] Barcode lookup endpoint and scan field (Enter-terminated input) with row focus in `inventory.tsx`; not-found message bn and en; test with a simulated wedge scanner

## Phase 4: Polish and E2E

- [X] T014 E2E: extend `e2e_state.py`/`e2e_roles.py`/`e2e_auth.py` (required reason and sign rules, atomic bulk, barcode lookup, low-stock counts, staff permissions, parallel adjustments, reconciliation 0 mismatches); browser pass bn and en, light and dark, desktop and 390px
- [X] T015 Remove dead code in `apps/web/src/lib/stock.ts` (client `lowStockLimit` rule); fix any lint or flaky test seen
