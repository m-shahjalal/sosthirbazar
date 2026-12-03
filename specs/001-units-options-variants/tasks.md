# Tasks: Units, options and variants

**Input**: spec.md, plan.md, data-model.md, contracts/api.md. Tests are included because the constitution requires them for rules and an end-to-end pass.

## Phase 1: Foundation (blocks everything)

- [X] T001 Add `apps/api/src/database/schema/unit.schema.ts`, `option.schema.ts`, `variant.schema.ts`; export from `schema/index.ts`
- [X] T002 Edit `product.schema.ts`, `stock-movement.schema.ts`, `order.schema.ts` per data-model.md
- [X] T003 `pnpm db:generate --name units_options_variants`; hand rewrite the SQL with the copy-to-backup pattern, recreate `products_fts` triggers on variants, add `variants_keep_one` and option-value triggers
- [X] T004 Write the backfill migration with guard inserts and seeded units; rehearse on a `sqlite3 .backup` copy of real data and compare audit counts
- [X] T005 [P] `apps/api/src/lib/units.ts` and `lib/variants.ts` (label, title, price range, stock level SQL) with Vitest tests
- [X] T006 Update `apps/api/src/database/README.md` (tables, 3NF rows, redundancy row per variant, audit queries); verify `drizzle-kit generate` and `check` are clean

## Phase 2: US1 and US2 - Settings (P1)

- [X] T007 [P] [US1] Admin routes for units in `modules/admin/index.ts` (list contract, usage guard)
- [X] T008 [P] [US2] Admin routes for options and values
- [X] T009 [P] [US1] `apps/web/src/routes/settings.units.tsx` and nav entry in `settings.tsx` / `settings.index.tsx`
- [X] T010 [P] [US2] `apps/web/src/routes/settings.options.tsx`
- [X] T011 [US1] bn + en messages in `packages/i18n/src/messages/admin.ts`; component gaps added to `packages/ui` first

## Phase 3: US3 and US5 - Products (P1)

- [X] T012 [US3] Product create, get, update, delete with variants in one batch; archive-when-ordered rule
- [X] T013 [US3] Product list query: price range, stock total, search by SKU and barcode, stock facet
- [X] T014 [US3] `apps/web` variants editor (option picker, generated rows, inline edit) in `products.$productId.tsx` and `products.new.tsx`
- [X] T015 [US3] Product list columns and facets in `products.index.tsx`
- [X] T016 [US5] Verify migrated data in the admin: every product opens with one default variant

- [X] T016a [US2] Attribute schema, admin routes, `apps/web/src/routes/settings.attributes.tsx`, product attributes card
- [X] T016b [US3] Variant fields: cost, approximate weight, continue selling in editor and API; relax stock CHECK in migration
- [X] T016c [US4] Storefront attribute filters in `StorefrontClient.tsx` and `lib/storefront-api.ts`

## Phase 4: US4 - Storefront and orders (P1)

- [X] T017 [US4] Storefront catalog and product detail variants in `modules/storefront/index.ts`
- [X] T018 [US4] Order placement (cost snapshot, continue selling, whole quantities) and discount validation per variant; failure diagnosis per variant; rate of 100 per line kept
- [X] T019 [US4] Admin order detail shows variant title and SKU from variant
- [X] T020 [P] [US4] `apps/storefront` product page picker, cart context with migration, checkout, order page, catalog data types
- [X] T021 [P] [US4] Contract tests for order placement (stock, concurrency of the last unit, discount)

## Phase 5: Polish and E2E

- [X] T022 E2E in browser, bn and en, desktop and phone width: settings, product with 3 variants, storefront purchase, order detail, ledger reconciliation endpoint returns no mismatches
- [X] T023 Fix any lint, type, test or pixel issue found along the way
- [X] T024 Remote rollout notes appended to the README runbook (staging first)

Dependencies: Phase 1 before all; Phase 2 and 3 can overlap after T006; Phase 4 after T012; T022 last.

- [X] T016d [US3] Variant image: schema + composite FK, picker in the variants editor, gallery switch in `ProductDetailClient.tsx`, image delete clears references
