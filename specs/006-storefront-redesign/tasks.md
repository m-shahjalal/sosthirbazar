# Tasks: Storefront redesign

Format: `- [ ] T### [P?] [US?] description with file paths`. `[P]` means it can run in parallel (different files, no dependency). Stories are independent and delivered in order US1 to US6 after Phase 0. Paths are relative to the repo root. Never run `next dev`, never edit `apps/storefront/tsconfig.json`, never hand edit generated files (`routeTree.gen.ts`, migration snapshots, `CHANGELOG.md`). No em dashes. Each story ends with its e2e additions and browser check passing before the next starts.

## Phase 0: Foundation (blocks every story)

- [X] T001 Back up local D1 to `scratchpad/before-006.sqlite`
- [X] T001a Move the existing e2e scripts from `/private/tmp/claude-501/-Users-shahjalal-workspace-bagdad/1c641578-8d6f-453b-84bb-7bc61ff23daf/scratchpad/e2e_*.py` into `scripts/e2e/` (repo root), fix any hard-coded scratchpad paths, and add `scripts/e2e/README.md` covering how to start the API on port 4300 (local D1, `.dev.vars`), the env vars the scripts read, how to run one script or all, and how to run the cleanup to the baseline; `e2e_006.py` (T032 onward) lives there too
- [X] T002 [P] `packages/ui/src/elements/sortable-list.tsx` and `sortable-tree.tsx` (dnd-kit, pointer, touch and keyboard sensors, announcements, `maxDepth` prop, indent and outdent by keyboard) with tests and a `dev.ui` entry; add `@dnd-kit/*` to `packages/ui/package.json`
- [X] T003 [P] `packages/contracts/src/home-sections.ts`: Zod schemas for the nine section types, `Text`, `Image`, `Link`, `sectionTypes`, limits (25 sections, 50 blocks, 256 KB), defaults; tests for valid and invalid documents and union parity
- [X] T004 Schema files `apps/api/src/database/schema/menu.schema.ts`, `collection.schema.ts`, `page.schema.ts`; extend `category.schema.ts` (`name_en`, `description_en`, `show_in_menu`); drop `storefrontHomepage` from `settings.schema.ts`; export from `index.ts`
- [X] T005 `drizzle-kit generate --name storefront_redesign`; hand review; append triggers (category and menu depth, cycle, slug history, link shape, kind immutable, manual or automated only, page version immutable, no delete with children), seeds (`menus` main and footer, footer "Track order" item, `pages.home`), the guarded `storefront_homepage` data migration into version 1 and the `all-products` collection, then `DROP TABLE storefront_homepage`
- [X] T006 Rehearse the migration on `scratchpad/before-006.sqlite` copy and on an empty database; apply to local; `drizzle-kit generate` reports no changes and `check` passes; integrity and foreign key checks
- [X] T007 [P] SQL level vitest for every trigger and CHECK (depth 4, cycle, history clash, link mismatch, kind change, version update, delete with children) in `apps/api/src/lib/storefront-schema.test.ts`
- [X] T008 [P] `apps/api/src/database/README.md`: table list, normal-form rows, removal of `storefront_homepage`, "no stored depth" note, audit queries
- [X] T009 `apps/api/src/lib/cache-purge.ts` (`purgeTags`, zone list, stub base URL `CF_API_BASE` for tests, failure to warning) and env config (`CF_ZONE_IDS`, `CF_PURGE_TOKEN`, `PREVIEW_SECRET`, `IMAGE_RESIZING`, `STOREFRONT_ORIGIN`) in `config/env.ts`, `.dev.vars.example`, `wrangler.jsonc`
- [X] T010 Rewrite `apps/api/src/middleware/cache.ts`: `Cache-Tag` from route-declared tags, widened allow-list, `s-maxage` bounded by next Dhaka midnight or schedule edge, ETag and 304 kept, no-store for preview and admin; update its tests
- [X] T011 `storefront` permission in `apps/api/src/auth/permissions.ts`, `requiredFor` for `/admin/menus`, `/admin/collections`, `/admin/pages`; permission tests
- [X] T012 [P] i18n scaffolding: key groups and error codes in `packages/i18n/src/messages/{storefront,admin}.ts` for bn and en (filled per story); parity test green
- [X] T013 [P] Storefront tokens in `apps/storefront/app/globals.css` (brand, strong, stronger, accent, surface, emerald ramp, type scale, spacing, 1280 container), global `:focus-visible`, reduced-motion rules; remove sky, rose, lime usages
- [X] T014 [P] Contrast test `apps/storefront/scripts/contrast.test.ts` over every foreground and background token pair (AA 4.5 and 3), plus a guard script for `outline-none` without `focus-visible`
- [X] T015 [P] Self-hosted fonts: subset Hind Siliguri (400, 500, 600, 700) and Noto Sans Bengali to bengali and latin `woff2` in `apps/storefront/public/fonts/`, `@font-face` with `font-display: swap`, preload the above-the-fold weights, remove Google Fonts links in `app/layout.tsx`
- [X] T016 [P] `apps/storefront/lib/image.ts` (`srcset` at 160, 320, 640, 960, `sizes`, `IMAGE_RESIZING` switch, fetchpriority for the first hero) with tests
- [X] T017 [P] `apps/storefront/lib/list-params.ts` (parse, normalise Bangla digits, drop defaults, serialise) with tests
- [X] T018 Admin navigation entries (Menus, Collections, Online store) in `apps/web/src/components/app-shell.tsx` with bn and en labels

## Phase 1: US1 Header and navigation (P1)

- [X] T019 [US1] `apps/api/src/lib/menus.ts`: validate tree (depth 3, 60 items, labels, link shape, one bottom nav item, 8 top items in main), save in one batch with `baseUpdatedAt`, resolve targets with warnings, effective language
- [X] T020 [US1] `apps/api/src/modules/admin/menus.ts` (list, get, put, link-targets) registered in `modules/admin/index.ts`; purge `menu:<handle>`; vitest for validation and resolve
- [X] T021 [US1] `apps/api/src/modules/storefront/menus.ts` `GET /storefront/menus/{handle}` with tags, hidden and unresolvable items omitted; vitest
- [X] T022 [P] [US1] Admin `apps/web/src/routes/menus.tsx` and `menus.$handle.tsx`: nested drag editor on `SortableTree`, item dialog (bn and en label, badge, link type picker for collection, category, product, page incl. Track order, URL), visibility switch, per-item warnings, sticky unsaved bar, 409 reload prompt; strings bn and en
- [X] T023 [P] [US1] Storefront `lib/storefront-api.ts` typed clients for menus and categories tree; `lib/nav-context.tsx` provider fed from `app/layout.tsx`
- [X] T024 [US1] `components/header/Header.tsx`: logo with width and height, global search field, language switch, account, cart (green, white-on-`#0d5620` badge, no "0" pill), 44px targets, non-sticky dismissible announcement, no location element (remove `IconMapPin` and `shell.zone`)
- [X] T025 [US1] `components/header/PrimaryNav.tsx` and `MegaMenu.tsx`: "Shop all" plus admin items, 150ms hover intent, click and Enter, Esc closes and returns focus, arrow key navigation, 2 levels, lazy L2, "See all (n)" links
- [X] T026 [US1] `components/header/MobileDrawer.tsx` (admin items, categories accordion with L1 to L3 drill-down and back, language, account, Track order), `BottomNav.tsx` (Home, Categories, Offers, Cart, Account, safe-area inset, no duplicate cart badge), `CartBar.tsx` above the nav, hide-on-scroll header at 56px
- [X] T027 [US1] `components/Footer.tsx` rendering the `footer` menu with the current year and category links; Track order in the header utility area
- [X] T028 [P] [US1] `app/track/page.tsx` and `components/TrackOrderForm.tsx`: order number and phone, client validation (shape, Bangla digits), one generic bn/en not found message, 429 message, redirect signed-in customers to `/account`, `lookupOrder` in `lib/storefront-api.ts`, opens `/orders/[orderNumber]?phone=`
- [X] T029 [P] [US1] API check that the order lookup answers identical status and body for unknown order, wrong phone and malformed phone, keeps its rate limit, and sends `no-store`; vitest in `modules/storefront`
- [X] T030 [P] [US1] Confirmation page: `CopyOrderNumber` button (text feedback and aria-live) and the tracking note in `app/orders/[orderNumber]/page.tsx` and `components/OrderView.tsx`; bn and en strings
- [X] T031 [US1] bn and en strings for header, nav, drawer, bottom nav, footer, track (`storefront.nav`, `storefront.track`, `admin.menus`)
- [X] T032 [US1] E2E `scripts/e2e/e2e_006.py` section "nav": menu CRUD, depth 4 refused (API and SQL), hidden item, missing target, 409 stale, staff read-only; track order (success, three identical failures, rate limit 429, signed-in redirect, footer default item, menu page link, confirmation note)
- [ ] T033 [US1] Browser pass bn and en at 1280px and 390px: header, mega menu (hover, click, keyboard, Esc), drawer drill-down, bottom nav with and without cart bar, footer, `/track`, confirmation page, admin menu editor drag by mouse and keyboard; screenshots checked, fix anything off

## Phase 2: US2 Category tree (P2)

- [ ] T034 [US2] `apps/api/src/lib/categories.ts`: tree with counts (own and descendants), descendant ids, move and reorder batches, slug history writes, failure diagnosis to `CATEGORY_TOO_DEEP`, `CATEGORY_CYCLE`, `SLUG_TAKEN`, `CATEGORY_IN_USE`
- [ ] T035 [US2] Move categories out of `modules/admin/catalog.ts` into `modules/admin/categories.ts` and add tree, move, reorder, delete checks, slug-history routes; keep the flat list; purge tags `category-tree`, `catalog`, `home`, menus; vitest
- [ ] T036 [US2] `modules/storefront/categories.ts`: `GET /storefront/categories/tree` and `/by-slug/{slug}` with breadcrumbs, redirect for history slugs, empties hidden; vitest
- [ ] T037 [US2] `apps/api/src/lib/catalog-query.ts` shared listing query (category with descendants, sort `newest`, `price_*`, `best_selling`, paging 24, out-of-stock last) and `modules/storefront/products.ts` `GET /storefront/products`; vitest for descendants and paging
- [ ] T038 [P] [US2] Admin `apps/web/src/routes/categories.tsx` rewritten: `SortableTree` with move and reorder, add child, counts, empty warning, bn and en names and description, show-in-menu switch, cover image, slug history dialog, delete refusal listing usages, archive confirmation
- [ ] T039 [P] [US2] Storefront `app/c/[...path]/page.tsx`: canonical redirect (301), 404, breadcrumbs with BreadcrumbList JSON-LD (`lib/jsonld.ts`), title and count, description, horizontally scrolling subcategory chips, grid, sort, load more, canonical and hreflang tags
- [ ] T040 [P] [US2] Replace the category pills and mega menu data with the tree API; drawer and footer use it; hide empty nodes; `app/sitemap.ts` includes visible categories
- [ ] T041 [US2] bn and en strings for categories and listing (`admin.categories`, `storefront.listing`)
- [ ] T042 [US2] E2E section "categories": depth 4 refused through API and raw SQL, cycle, move, reorder stale 409, counts include descendants, empty hidden, slug change gives 301 and history clash refused, wrong ancestors 301, delete refused with usages
- [ ] T043 [US2] Browser pass bn and en, 1280px and 390px: category page at each level, chips, breadcrumbs, admin tree drag and keyboard, warnings

## Phase 3: US3 Collections (P3)

- [ ] T044 [US3] `apps/api/src/lib/collections.ts`: visibility (Dhaka window), rule compiler to Drizzle conditions (field OR, `match_mode` AND or OR), sorts including `best_selling` (30 Dhaka days, non-cancelled) and `shuffle` (fnv1a32 in code, cap 2000), expiry boundary helper
- [ ] T045 [US3] Extend `lib/catalog-query.ts` with `collection`, `manual` order, `shuffle`, `railMode`; vitest for every rule field, all and any, schedule edges at Dhaka midnight, shuffle stability across pages and change next day, best selling window
- [ ] T046 [US3] `apps/api/src/modules/admin/collections.ts` (list contract, create, get, patch, products put, rules put, preview, delete with `COLLECTION_IN_USE` incl. draft and latest page JSON scan); purge `collection:<id>`, `home`; vitest
- [ ] T047 [US3] `modules/storefront/collections.ts` `GET /storefront/collections/{slug}` (404 outside window or draft, related, available sorts)
- [ ] T048 [P] [US3] Admin `routes/collections.index.tsx` (list, filters, status and visibility badges) and `collections.$collectionId.tsx`: details, bn and en text, banner with alt, schedule dates, default sort, manual product list with `SortableList` and `item-picker`, rule builder `components/rule-builder.tsx` with live preview count and sample
- [ ] T049 [P] [US3] Storefront `app/collections/[slug]/page.tsx`: banner 3:1, intro, seasonal tag with date range, grid, sort, load more, related collections, 404 outside window, `app/sitemap.ts` update
- [ ] T050 [US3] Menu link target picker and resolve for collections (visibility aware); homepage migration collection `all-products` verified
- [ ] T051 [US3] bn and en strings (`admin.collections`, `storefront.collection`)
- [ ] T052 [US3] E2E section "collections": manual order, each rule field, any vs all, schedule edges (clock override in development), sorts, shuffle stable across pages, out-of-stock behaviour, delete refused when used, preview endpoint, cache purge tag
- [ ] T053 [US3] Browser pass bn and en, 1280px and 390px: collection page, seasonal tag, admin rule builder and manual drag

## Phase 4: US4 Homepage editor (P4)

- [ ] T054 [US4] `apps/api/src/lib/pages.ts`: read draft and published, save draft with stale check, publish batch with prune to 10, discard, rollback copy, versions list, resolve sections to `ResolvedSection` (drop disabled, scheduled out, invalid, unknown, unresolved, below `minProducts`), fallback sections
- [ ] T055 [US4] `lib/preview-token.ts` (HMAC, 30 minutes, page-bound) with tests for valid, tampered, expired, wrong page
- [ ] T056 [US4] `modules/admin/pages.ts` per contract (get, put draft, delete draft, publish, versions, rollback, preview-token) with `SECTION_INVALID` detail; purge `home` on publish and rollback; vitest including 25 and 50 caps and 10 version prune
- [ ] T057 [US4] `modules/storefront/home.ts` `GET /storefront/home` and `?preview=`; remove `homepage` from `/storefront/settings`; delete `readHomepage`, `saveHomepage`, `homepageSchema` and the old admin form
- [ ] T058 [US4] Storefront section registry `components/sections/registry.tsx` and components with skeletons: `HeroCarousel` (no autoplay by default, 16:6 and 4:3, text-only slide), `AnnouncementBar`, `CategoryStrip`, `UspBar`, `ProductRail`, `Banner`, `CategoryGrid`, `ProductGrid`, `RichText` (sanitised), first image priority
- [ ] T059 [US4] `app/page.tsx` renders sections (and preview with `noindex`); delete `StorefrontClient.tsx` and `HeroBanner.tsx` once nothing imports them (T091 verifies)
- [ ] T060 [P] [US4] Admin `routes/online-store.tsx` rewritten: section list on `SortableList`, hide and show, schedule dates, add-section picker, `components/section-form.tsx` generated from the JSON Schema with custom fields (Text bn and en, image with alt, link, collection, category, blocks add and drag), needs-attention state, Save draft, Preview tab, Publish, Discard, unpublished-changes bar
- [ ] T061 [P] [US4] Versions dialog (10 versions, who and when, view, rollback with confirmation) and stale 409 handling
- [ ] T062 [US4] bn and en strings (`admin.homepage`, section labels and field labels)
- [ ] T063 [US4] E2E section "homepage": migrated version 1 content, draft invisible publicly, preview token good and bad, publish visible within 5 seconds with purge recorded, prune keeps 10, rollback, stale 409, invalid and unknown sections, delete of used collection refused
- [ ] T064 [US4] Browser pass bn and en, 1280px and 390px: each section type on `/`, editor flow add, reorder, hide, schedule, preview, publish, rollback; empty section hides

## Phase 5: US5 Search and filters (P5)

- [ ] T065 [US5] `lib/search.ts` (normalise, LIKE over name, display title, category names, brand value, prefix rank) and facets in `catalog-query.ts` (brand, price range, in stock, organic, deals with counts excluding own filter); vitest
- [ ] T066 [US5] `GET /storefront/search/suggest` and `q`, `price_*`, `in_stock`, `brand`, `organic`, `deals`, `attr`, `relevance` on `/storefront/products`; vitest for each and for invalid combos (400)
- [ ] T067 [P] [US5] `app/search/page.tsx` server rendered with empty state and category suggestions; `components/listing/` `FilterBar`, `FilterSheet` (bottom sheet with Apply and count), `ActiveChips`, `SortSelect` (44px), `LoadMore` (updates `?page=`, server renders up to 5 pages), works without JavaScript through links and a GET form
- [ ] T068 [P] [US5] `SearchBox` suggestions (200ms debounce, keyboard navigation, Enter goes to `/search`); apply the same filter UI to category and collection pages
- [ ] T069 [US5] Retire `GET /storefront/catalog` client filtering usage: move delivery zones to `GET /storefront/delivery-zones`, update checkout and product pages, remove the old endpoint and its cache entry
- [ ] T070 [US5] bn and en strings (`storefront.search`, `storefront.filters`)
- [ ] T071 [US5] E2E section "search": Bangla and English terms, each filter, sort, pagination, Bangla digits, URL round trip (same results from a copied URL), 400 on bad sort, suggest limits, cache keyed on `q`
- [ ] T072 [US5] Browser pass bn and en, 1280px and 390px: search, filter sheet, chips, back and forward, load more, copied URL in a new tab

## Phase 6: US6 Polish (P6)

- [ ] T073 [US6] `components/ProductCard.tsx` rewritten per audit (square `object-contain` image, 2 line name, unit once, price row, single discount badge, leaf icon, 44px button and stepper in the same footprint, out-of-stock state with text, hover only on fine pointers and not under reduced motion) and `ProductGrid` columns 2, 3, 5, 6
- [ ] T074 [US6] Add `imageWidth`, `imageHeight`, `imageAlt` to product images (upload step stores size; API returns it); legacy images get `aspect-ratio` boxes; verify no layout shift
- [ ] T075 [US6] Apply the type scale and spacing tokens across pages (H1 32/26, H2 24/20, card title 16/15, price 18/17, meta 14/13; body 16, line height 1.6, `lang` follows language); no text under 14px for body
- [ ] T076 [P] [US6] Product page and cart drawer aligned to tokens, targets and focus (`ProductDetailClient.tsx`, `CartDrawer.tsx`, `CheckoutClient.tsx`), cart bar safe-area fix
- [ ] T077 [P] [US6] Reduced motion in carousel, `TopLoader.tsx`, hover transforms, smooth scroll; verify with emulated `prefers-reduced-motion`
- [ ] T078 [P] [US6] Keyboard and screen reader sweep: roles, labels, aria-live for counts and copy button, skip link, focus return from drawer, sheet and mega menu; fix every `outline-none`
- [ ] T079 [US6] SEO: `app/sitemap.ts`, `app/robots.ts`, `rel=canonical` and hreflang, JSON-LD (BreadcrumbList, Product, ItemList), `noindex` on preview and search with filters
- [ ] T080 [US6] Cache audit: repeat requests return HIT for home, menus, tree, lists, collection and product; purge on each trigger (publish, menu, collection, category, product edit, stock to zero and from zero) recorded in e2e; ordinary decrement purges only `product:<id>`
- [ ] T081 [US6] Hook `purgeTags` into product, variant, stock and category write paths in `apps/api/src/modules/admin/*` and `lib/stock.ts` (before and after availability comparison); vitest
- [ ] T082 [US6] Lighthouse mobile audits (Chrome DevTools) on `/`, `/c/<path>`, `/collections/<slug>`, `/search?q=` and a product page; targets Performance >= 90, Accessibility >= 95, Best Practices >= 95, SEO >= 95, CLS <= 0.05, LCP <= 2.5s; fix regressions and record scores in this file
- [ ] T083 [US6] Full browser pass bn and en at 1280px and 390px on every page (Constitution X, pixel check, long Bangla names, long admin labels, empty states, out-of-stock), fix everything found even if unrelated

## Phase 6b: US7 Checkout redesign (P7)

- [ ] T092 [US7] Read the current flow first: `apps/storefront/components/CheckoutClient.tsx`, `apps/api/src/lib/place-order.ts`, `lib/payments.ts`, `lib/discounts.ts`, `modules/storefront/index.ts` orders route; reproduce today's checkout end to end at 390px as the baseline (screenshots, event payloads for `InitiateCheckout` and `Purchase`)
- [ ] T093 [US7] `apps/api/src/lib/place-order.ts`: optional `expectedLines` and `expectedTotal`, `CART_CHANGED` 409 with `changes`, `cart` and `total` before any write; keep the in-batch final check; update OpenAPI schema; vitest for price up, price down, stock short, unavailable, no `expectedLines` (unchanged behaviour), idempotent replay
- [ ] T094 [P] [US7] `apps/storefront/lib/phone.ts` client `normalizePhone` with Bangla digits, tested against the API cases; `lib/checkout-state.ts` reducer, field rules and `localStorage` guest memory (try/catch, no payment fields, forget action) with tests
- [ ] T095 [US7] Split `CheckoutClient.tsx` into `components/checkout/*` (form, five `fieldset` sections with legends and step indicator, `OrderSummary`, `StickyPlaceBar`, `PromoField`, `FreeDeliveryProgress`, `ErrorSummary`); move promo, TrxID and analytics logic unchanged
- [ ] T096 [US7] Contact and address sections: visible labels, blur validation, `autocomplete` and `inputmode`, 16px and 44px, saved address cards for signed-in customers via `account-api.ts`, optional OTP login link that returns to checkout with cart and form intact
- [ ] T097 [US7] Zone section with fee, ETA and free-delivery progress bar (text and `aria-live="polite"`); promo collapsible with applying, applied, removed states
- [ ] T098 [US7] Payment section: method cards, numbered manual-banking steps from the admin instructions, `CopyField` for merchant number and exact amount, sender number and TrxID with format hints and inline validation, cash note
- [ ] T099 [US7] Placement flow: loading state, disabled while pending, idempotency key kept in a ref and `sessionStorage`, `ChangedLinesDialog` for `CART_CHANGED` with explicit confirm, human bn/en errors, network failure keeps everything and offers retry, scroll to and focus the first error
- [ ] T100 [US7] Layout: sticky summary on desktop, collapsible summary and sticky bottom bar on mobile with safe-area padding, bottom nav and cart bar hidden on this route, no field hidden behind the bar
- [ ] T101 [P] [US7] Confirmation page (`app/orders/[orderNumber]/page.tsx`, `components/OrderView.tsx`): number with copy button, `/track` link and note (shares `CopyOrderNumber` with T030), payment status explanation per state, summary, next steps and hotline
- [ ] T102 [P] [US7] bn and en strings (`storefront.checkout`, errors, hints, step texts, status explanations); parity test green
- [ ] T103 [P] [US7] Accessibility pass: fieldset and legend, aria-live for errors and totals, keyboard order, focus return from dialog, contrast test covers the new tokens, no `outline-none`
- [ ] T104 [US7] E2E section "checkout" in `scripts/e2e/e2e_006.py` per the plan: guest and signed in, cash and bKash, phone formats, every validation and error path, `CART_CHANGED` flow, duplicate and bad TrxID, promo, double submit and network retry create one order, analytics events once each with unchanged payloads, confirmation content
- [ ] T105 [US7] Browser pass bn and en at 390px and 1280px: every section, collapsed and open summary, sticky bar with keyboard open, error focus and scroll, changed lines dialog, copy buttons, confirmation page, remembered details after reload; screenshots checked, fix everything found
- [ ] T106 [US7] Lighthouse mobile on `/checkout` and the confirmation page (same thresholds as T082) and a manual Meta Pixel and GA event check in the browser

## Phase 7: Cross-cutting verification and cleanup

- [ ] T084 [P] `tsc` for `apps/api`, `apps/web`, `apps/storefront`; lint; full vitest; i18n parity test; contrast test; `outline-none` guard
- [ ] T085 `drizzle-kit generate` reports no changes, `drizzle-kit check` passes, integrity and foreign key checks, audit queries from the README return no rows
- [ ] T086 Run all existing e2e suites (checkout, orders, inventory, OTP) and `e2e_006.py` end to end; fix flakiness
- [ ] T087 [P] `docs/deployment.md`: new secrets (`CF_ZONE_IDS`, `CF_PURGE_TOKEN`, `PREVIEW_SECRET`), Image Resizing switch, migration runbook (back up, staging first, API after migration), purge token scope
- [ ] T088 Delete dead code (`StorefrontClient.tsx`, `HeroBanner.tsx`, old settings routes and strings, old catalog route) and confirm nothing imports it
- [ ] T089 Clean up to baseline (seed products and stock, ledger drift 0, no test menus, collections, categories, page versions beyond the migrated one, no test customers or orders)
- [ ] T090 Update this file with Lighthouse scores and the list of follow-ups (FTS5, per-page editors, brand pages)
- [ ] T091 Final check that `/storefront/catalog` and the old `homepage` settings are gone from code, OpenAPI and docs

## Dependencies and parallelism

- Phase 0 blocks all stories; inside it T002, T003, T007, T008, T012 to T017 are parallel; T004 then T005 then T006 are sequential.
- US1 needs T002, T009 to T013, T018. US2 needs US1's tree consumers (T023) but its API can start after Phase 0. US3 needs T037. US4 needs T003, T044 to T047 (collections), T058 needs T016. US5 needs T037 and T045. US6 needs everything it polishes.
- Within a story: API tasks, then UI tasks (marked [P]), then strings, then e2e, then browser pass.
- US7 needs only Phase 0 and US1 (header, `CopyOrderNumber` from T030); T093 comes before T099; T094 before T095.
- Task count: 107 (T001a is the extra early task).

## Phase 8: Storefront admin editor (redesign of the Online store admin, replaces the Homepage and Menus pages)

- [X] T101 Migration `storefront_editor`: `storefront_hero_images`, `storefront_nav_categories` (max 5 trigger), `store_social_links`, `store_seo`; columns on `collections` (`sort_order`, `show_on_home`), `store_profile` (`whatsapp`, `about`, `mission`, `vision`), `storefront_homepage` (announcement enabled and link, CTA); applied locally; `db:check` clean
- [X] T102 `apps/api/src/lib/storefront-editor.ts` and `modules/admin/storefront.ts`: stats, hero, nav, info, SEO, collections CRUD, reorder, product list; `storefront` permission on `/admin/storefront/*`
- [X] T103 `modules/storefront/home-config.ts` `GET /storefront/home-config` (uncached)
- [X] T104 API tests `lib/storefront-editor.test.ts`: nav limit (API and trigger), hero, info, SEO, collections CRUD, reorder, products, delete guard, home config, stats
- [X] T105 Admin `/online-store` (overview with six KPI cards) and `/online-store/builder` (five cards with edit dialogs); redirects from `/menus*`; sidebar item Storefront; bn and en strings (`admin.storefrontPage`)
- [X] T106 Storefront renders it: top badge, header nav categories, hero (images, CTA), home collection rows, Belmonte-style footer with store information and social links, contact page about, mission and vision, SEO metadata
- [X] T107 Browser pass (screenshots in `specs/006-storefront-redesign/screens/`)
- [ ] T108 Browser pass in Bangla at 390px for the admin builder, and the hero image upload and social link edit through the dialogs (API verified, UI path covered for nav and collections only)
