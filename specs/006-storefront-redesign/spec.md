# Feature Specification: Storefront redesign (navigation, collections, category tree, homepage editor)

**Feature Branch**: `006-storefront-redesign`
**Created**: 2026-12-03
**Status**: Draft
**Input**: Full storefront redesign. Admin-managed menus, a 3 level category tree, collections (manual and automated), a section based homepage editor with draft, publish and rollback, server-side search and filters, a new header, mobile drawer and bottom nav, a product card redesign, accessible colour tokens and self-hosted fonts, and edge caching that is purged on publish. Rules and research: `specs/decisions.md` (section "Storefront redesign (006)"), `specs/_research/storefront-patterns.md`, `specs/_research/storefront-ux-audit.md`.

## Delivery order

Each story ships on its own and leaves the store working. Priority order: US1 Header and navigation, US2 Category tree, US3 Collections, US4 Homepage editor, US5 Search and filters, US6 Polish, US7 Checkout redesign (independent of US2 to US6; it only needs the Phase 0 tokens and the US1 header). Guest order tracking (`/track`) is part of US1. Foundations that every story needs (tokens, fonts, bn/en strings, cache purge helper) are a small shared phase in `tasks.md`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Header and navigation (Priority: P1)

A shopper sees a clean header with the logo, a global search field, language switch, account and cart. On desktop a primary nav (a "Shop all" mega menu plus the items the admin put in the `main` menu) sits under the header. On a phone there is a sticky 56px header with search, a bottom nav of at most 5 items, and a drawer. The admin edits the `main` and `footer` menus in a nested drag editor.

**Why this priority**: it is the first thing every visitor sees, it removes the location chip and the contrast failures, and it gives the admin a way to control navigation before the other stories add destinations.

**Independent Test**: in the admin, build a 3 level `main` menu with a bn and en label per item, hide one item, save. Load the storefront in bn and en at 1280px and 390px: the visible items appear, the hidden one does not, the mega menu shows 2 levels and is keyboard operable, the mobile drawer drills down and back, the bottom nav shows Home, Categories, Offers, Cart, Account.

**Acceptance Scenarios**:

1. **Given** a menu with nested items, **When** the admin drags an item under another, **Then** depth is limited to 3 and a fourth level is refused with a bn/en message; the order and nesting persist after reload.
2. **Given** an item linking to a collection, category, product, page or URL, **Then** the storefront resolves the target at render time; an item whose target is missing or hidden is not shown and the admin sees a warning on that item.
3. **Given** desktop, **When** the shopper hovers "Shop all" for 150ms, presses Enter or clicks, **Then** the mega menu opens with an L1 rail and L2 columns; Esc closes it and returns focus to the trigger.
4. **Given** a phone, **When** the shopper scrolls down, **Then** the header hides; scrolling up shows it; the bottom nav stays and respects the safe-area inset.
5. **Given** a non-empty cart, **Then** the floating cart bar shows above the bottom nav and the nav cart item shows no duplicate badge; **Given** an empty cart, **Then** no "0" pill is shown anywhere.
6. **Given** the language is switched, **Then** all labels switch, `lang` on the document follows, and an item with no `en` label shows its `bn` label.
7. **Given** a guest with an order number and phone, **When** they open `/track` (linked as "Track order" from the header utility area, the mobile drawer and the footer), enter both and submit, **Then** the order page opens; a wrong number, a wrong phone, or a malformed value shows one generic bn/en "Order not found, check the number and phone" message that is identical whether or not the order exists, and repeated attempts are rate limited by the existing order lookup limit (429 shows a bn/en "try again later" message).
8. **Given** a signed-in customer, **When** they open `/track`, **Then** they are redirected to My orders (`/account`).
9. **Given** an order was just placed, **Then** the confirmation page shows the order number with a copy button (feedback by text, not colour alone) and the note "Track any time at /track with this number and your phone" in bn and en.
10. **Given** the `footer` menu, **Then** "Track order" is a default item (page link `track`) that the admin can hide, move or remove, and it can be added to any menu as a page link.
11. **Given** the header, **Then** there is no location or area element anywhere, the logo has width and height, and the account and cart targets are at least 44px.

---

### User Story 2 - Category tree (Priority: P2)

The admin manages categories as a tree of at most 3 levels with drag to reorder and move, sees descendant product counts and warnings for empty nodes, and renames slugs safely. Shoppers browse `/c/<path>` pages with breadcrumbs, subcategory chips and the products of that category and all of its descendants.

**Why this priority**: the mega menu, drawer and category pages need a real hierarchy. Today a parent category shows nothing and category state has no URL.

**Independent Test**: create department > category > subcategory with products at each level, then open `/c/department`: it lists products of all three levels with the right count, breadcrumbs, and chips for the children. Try to add a fourth level through the UI and through a direct API call: both are refused. Rename a slug: the old URL answers 301 to the new one.

**Acceptance Scenarios**:

1. **Given** a node at depth 3, **When** the admin tries to give it a child, or to move a subtree so any node would reach depth 4, **Then** the database refuses it and the API answers 400 `CATEGORY_TOO_DEEP`; a move into its own subtree answers 400 `CATEGORY_CYCLE`.
2. **Given** a tree, **Then** every node shows the count of active, published products in itself and its descendants; the admin list shows empty nodes with a warning; the storefront hides nodes with no visible products from menus, the drawer, the sitemap and the category strip (the page itself answers 404 only when the category does not exist or is archived; an empty visible-less node renders an empty state).
3. **Given** a slug change, **Then** the old slug is kept in a history and `/c/<old>` answers 301 to the canonical path; a new category cannot take a slug that is in the history of another category.
4. **Given** `/c/a/b/c` where the last segment exists but the ancestors in the URL are wrong, **Then** the response is a 301 to the canonical `/c/a/b/c` path of that category.
5. **Given** a category page, **Then** it shows breadcrumbs (with BreadcrumbList JSON-LD), title with product count, short description, subcategory chips that scroll horizontally, and the product grid with the same sort, pagination and URL state as search (US5).
6. **Given** deleting a category that has products, children or menu references, **Then** it is refused with a reason (409), and archiving is offered.
7. **Given** archiving a category with children, **Then** the admin is asked to confirm that the subtree is hidden; products keep their category.

---

### User Story 3 - Collections (Priority: P3)

The admin creates collections of products. A manual collection is an ordered list picked by hand. An automated collection is defined by rules (category, attribute such as brand, price range, in stock, on discount, organic, new within N days) matched with all or any. A collection has an optional schedule, a default sort and an optional banner. Shoppers open `/collections/<slug>` and see the products, with filters and sort.

**Why this priority**: collections feed the homepage rails, the menu and campaigns (seasonal, deals) and are the data source the editor in US4 needs.

**Independent Test**: create a manual collection (drag order), an automated "deals" collection (`compare_at > price`, in stock) and a seasonal collection that starts tomorrow. Open each: the manual order is respected, deals lists only discounted in-stock products, the seasonal one answers 404 today and appears after its start date. Shuffle shows the same order all day and a different order the next day.

**Acceptance Scenarios**:

1. **Given** a manual collection, **When** the admin drags products, **Then** "manual" sort shows exactly that order on the storefront.
2. **Given** an automated collection with rules and `match=all|any`, **Then** membership is computed from the live catalog; there is a preview of the matching products and count while editing rules; changing a product's price or stock changes membership with no manual step.
3. **Given** `startsAt` and `endsAt` (Dhaka calendar dates, both inclusive, both optional), **Then** the collection is visible only inside the window; outside it `/collections/<slug>` answers 404 and carriers (menu items, homepage sections) hide themselves; the cache expires no later than the next boundary.
4. **Given** the sort options manual, best selling (units sold in the last 30 Dhaka days), price low-high, price high-low, newest and shuffle, **Then** each works on the server; shuffle uses a seed derived from the collection and the Dhaka date, so the order is stable within a day and pagination never repeats or skips a product.
5. **Given** out-of-stock products, **Then** they are hidden from rails and carousels and shown last (dimmed) on collection pages.
6. **Given** a collection used in a menu item or a homepage section, **When** the admin deletes it, **Then** it is refused and the usages are listed.
7. **Given** a collection with too few products for a rail (below the section's `minProducts`), **Then** the rail hides itself on the homepage.

---

### User Story 4 - Homepage editor (Priority: P4)

The admin builds the homepage as an ordered list of sections: pick a section type, edit its settings in a form generated from that type's schema, drag to reorder, hide or show, and optionally schedule. The admin saves a draft, previews it in a separate tab through a signed link, publishes, and can roll back to any of the last 10 published versions. The existing homepage settings (announcement, hero text, free delivery text) become sections automatically.

**Why this priority**: it replaces the hard-coded hero and the five fixed text settings, but the storefront already works without it (US1 to US3 give nav and collections), so it follows them.

**Independent Test**: from the migrated homepage, add a `product_rail` pointing at a collection, reorder it above the hero, save draft: the public homepage is unchanged; the preview link shows the change; publish: the public homepage changes within the cache window (immediately after purge); roll back: the previous version is public again.

**Acceptance Scenarios**:

1. **Given** the section types `hero_carousel`, `announcement`, `category_strip`, `usp_bar`, `product_rail`, `banner`, `category_grid`, `product_grid`, `rich_text`, **Then** each has a validated schema, a settings form with bn and en fields where text is shown, and a "needs attention" state when its settings are incomplete (for example no alt text).
2. **Given** a draft, **Then** the public page never shows it; the admin sees "unpublished changes" and can discard them (reset the draft to the published version).
3. **Given** the preview link, **Then** it opens `/` rendering the draft, is `noindex`, is never cached, and stops working after 30 minutes or when the secret changes; a tampered token is refused.
4. **Given** publish, **Then** a new version is stored, only the last 10 are kept, the edge cache for the homepage is purged, and the version list shows who published and when.
5. **Given** rollback to version N, **Then** a new published version with N's content is created (history is never rewritten) and the draft is set to it.
6. **Given** a section with a schedule or disabled, **Then** the storefront omits it; unknown section types and sections whose data fails validation render nothing and never break the page.
7. **Given** more than 25 sections, or more than 50 blocks in a section, **Then** save is refused.
8. **Given** the first deploy, **Then** the old `storefront_homepage` row is converted into sections (announcement, hero, usp bar, default rails) as version 1 and the old settings UI is gone.
9. **Given** two admins editing, **Then** a save with a stale `baseVersion` is refused with 409 and the admin is asked to reload.

---

### User Story 5 - Search and filters (Priority: P5)

Shoppers use a global `/search?q=` page and the filters on category and collection pages. All filtering, sorting and paging run on the server and the URL holds the state (query, price range, in stock, brand, organic, deals, sort, page), so links are shareable and the back button works. On a phone the filters open in a bottom sheet.

**Why this priority**: it needs the category tree and collections to be useful, and it replaces the client-side filtering of the homepage.

**Independent Test**: search a Bangla term and an English term, apply price, brand and in-stock filters, sort, load more, then copy the URL into a new tab: the same results appear. Back and forward restore each state.

**Acceptance Scenarios**:

1. **Given** `/search?q=চাল`, **Then** matching products (name, display title, brand, category name in either language) are returned from the server with the total count; an empty result shows suggestions (top categories).
2. **Given** filters and sort, **Then** the URL changes (replace for typing, push for applied filters), chips show active filters and a "clear all" resets them.
3. **Given** 24 products per page, **Then** "Load more" appends the next page and updates `?page=` so a reload shows pages 1..N (server renders up to the requested page count, capped at 5 pages), and `rel=canonical` points at the unpaged URL.
4. **Given** a phone, **Then** filters open in a bottom sheet with an Apply button showing the result count.
5. **Given** the header search field, **Then** typing shows up to 5 product and 3 category suggestions from the server after 200ms debounce; Enter goes to `/search`.
6. **Given** no JavaScript for the first load, **Then** the result page is server rendered.

---

### User Story 6 - Polish: product card, tokens, fonts, accessibility, performance (Priority: P6)

The product card, grid, colours, type scale, fonts, focus states and image handling follow the UX audit, and pages meet a performance budget.

**Why this priority**: most of it can only be judged once the pages exist, but the tokens and fonts needed by US1 are in the shared phase.

**Independent Test**: Lighthouse mobile on `/`, `/c/<path>`, `/collections/<slug>`, `/search?q=` and a product page: Performance >= 90, Accessibility >= 95, no layout shift from images or fonts. Keyboard-only run through header, mega menu, filters, cart.

**Acceptance Scenarios**:

1. **Given** a product card, **Then** it shows (in order) a square `object-contain` image on white, the name clamped to 2 lines, the unit once, the price row (with struck compare-at price and one discount badge), and a 44px button; the stepper replaces the button in the same footprint; organic is a small leaf icon; text never goes below 14px (12px only for non-essential badges).
2. **Given** an out-of-stock product, **Then** the image is at 50% opacity, a disabled "Out of stock" button (or Notify) is shown and state is not conveyed by colour alone.
3. **Given** the colour tokens, **Then** all text and icon pairs meet WCAG AA (4.5:1 for text under 18px, 3:1 for large text and UI), primary buttons use `#116a28` (hover `#0d5620`), `#228b3e` is used only for large fills, icons and the logo, orange only for offers (`#c2410c` as text).
4. **Given** fonts, **Then** Hind Siliguri (and Noto Sans Bengali as fallback) are self-hosted, subset to bengali and latin, `font-display: swap`, preloaded for the weights used above the fold, with no render-blocking third-party CSS.
5. **Given** keyboard use, **Then** every interactive element shows a 2px `#116a28` ring with 2px offset on `:focus-visible`, and no `outline: none` remains without a replacement.
6. **Given** `prefers-reduced-motion: reduce`, **Then** carousels do not autoplay or animate, hover transforms and the loader are disabled.
7. **Given** any image, **Then** it has width, height and alt text, is served at the closest of 160, 320, 640, 960 wide with `srcset` and `sizes`, lazy except the first hero image which has `fetchpriority="high"`.
8. **Given** a public list or home response, **Then** it is served from the edge cache (`HIT`) on repeat requests, and a publish, a collection or menu edit, a category change, a product edit or an out-of-stock transition makes the new data visible within 5 seconds.

---

### User Story 7 - Checkout redesign (Priority: P7)

A shopper, with or without an account, checks out on one page of clear sections: Contact, Delivery address, Delivery zone (fee and ETA), Payment method, Review. It is mobile first: on a phone the order summary is collapsible at the top and a sticky bottom bar shows the total and "Place order"; on desktop the summary is sticky on the right. Guests are never forced to log in; an optional "Log in with OTP" link prefills the form.

**Why this priority**: checkout is where revenue is won or lost, but the current flow works (guest checkout, idempotent placement, promo, manual payments, tracking events), so the redesign is delivered after navigation and catalog work and reuses the tokens and components from them.

**Independent Test**: at 390px and 1280px in bn and en, place a cash order and a bKash order as a guest, then as a signed-in customer; force each error path (invalid phone, empty required fields, price change, sold-out line, wrong TrxID format, duplicate TrxID, network drop) and confirm each is explained, focused, and that no order is lost or duplicated on retry.

**Acceptance Scenarios**:

1. **Given** the checkout page, **Then** it shows the five sections in order, each a `fieldset` with a `legend`, a step indicator, and every field has a visible label (no placeholder-only fields); inline validation runs on blur and again on submit; inputs are 16px with at least 44px height and targets.
2. **Given** desktop, **Then** the order summary (lines, subtotal, discount, delivery fee, total) is sticky on the right; **Given** mobile, **Then** the summary is a collapsible panel at the top (collapsed shows the item count and total) and a sticky bottom bar above the safe-area inset shows the total and the "Place order" button.
3. **Given** a phone entered as `01712345678`, `+8801712345678`, `8801712345678` or Bangla digits, **Then** it is normalised to one canonical display and the same value the API stores (`normalizePhone`); an invalid number shows a bn/en hint; the field uses `type="tel"`, `inputmode="tel"`, `autocomplete="tel"`; name uses `autocomplete="name"`, address fields use `address-line1` and the like.
4. **Given** a guest, **Then** name, phone and address are remembered in `localStorage` (never payment details, TrxID or promo) with a clear "forget my details" action, and storage failures are ignored; **Given** a signed-in customer, **Then** their saved addresses are offered as selectable cards with an "new address" option and name and phone are prefilled.
5. **Given** a guest, **Then** an optional "Have an account? Log in with OTP" link opens the login flow and returns to checkout with the cart intact and the form prefilled; checkout never requires login.
6. **Given** the promo code, **Then** it is a collapsible field (collapsed by default) that shows applying, applied (code, name, amount, a remove action) and removed states with text and icon, not colour alone; an invalid code shows a bn/en reason.
7. **Given** a delivery zone with a free delivery threshold, **Then** the fee and ETA are shown per zone and a progress bar with text says "Add ৳X more for free delivery" (or "Free delivery unlocked"), announced politely to screen readers when the total changes.
8. **Given** a manual mobile banking method (bKash, Nagad, Rocket), **Then** the section shows numbered step-by-step instructions in the admin-configured language, the merchant number and the exact amount to send, each with a copy button (text feedback "Copied"), and sender number and TrxID fields with format hints and inline validation; cash on delivery shows its own short note.
9. **Given** placement, **When** a line price or stock changed since the cart was built, **Then** nothing is placed, the changed lines are listed (old and new price, new available quantity or removed), the cart is updated, and the shopper must confirm explicitly ("Confirm and place order") before the order is created; unchanged lines are not shown as changes.
10. **Given** the submit button, **Then** it shows a loading state, is disabled while a request is in flight, and a repeated tap or parallel request with the same idempotency key creates exactly one order.
11. **Given** any error (validation, stock, price, duplicate TrxID, rate limit, server, offline), **Then** a human bn/en message is shown in an `aria-live="assertive"` summary at the top of the form and next to the field, the page scrolls to and focuses the first problem; on network failure the form, cart and idempotency key are kept, a retry button is offered, and retrying never creates a second order.
12. **Given** a placed order, **Then** the confirmation page shows the order number with a copy button, a link to `/track`, a plain-language payment status explanation (cash on delivery, manual payment awaiting verification, paid), an order summary, and next steps (what happens next, delivery ETA, hotline), as in US1 scenario 9.
13. **Given** analytics, **Then** `InitiateCheckout` still fires once per checkout visit and `Purchase` once per placed order (browser pixel and server event unchanged), with the same payloads and de-duplication id as today.
14. **Given** keyboard only, **Then** tab order follows the visual order (sections, summary toggle, submit), the totals region is `aria-live="polite"`, and focus is never trapped.

---

### Edge Cases

- Admin text is long: labels are capped (menu label 40, badge 12, section titles 80), titles are clamped, and the layout never overflows at 390px.
- A menu item, section or collection points at something deleted, hidden, archived or scheduled out: it is skipped on the storefront and flagged in the admin.
- A category has more than 12 L1 siblings: the mega menu rail scrolls; only L1 nodes flagged "show in menu" appear in the rail.
- A published homepage has zero valid sections: the storefront shows a minimal fallback (header, search prompt, all-categories grid) so the page is never blank.
- The cache purge API is unreachable: the publish still succeeds, the failure is logged and shown to the admin as a warning, and the TTL (60s) bounds staleness.
- Time zones: schedules are Dhaka calendar dates; the cache expiry is computed from the next Dhaka midnight boundary.
- The shuffle seed rolls over at Dhaka midnight; the response `Cache-Control` ends at that boundary.
- Bangla digits in `?price_min=` and `page` are accepted and normalised.
- Concurrent reorder in the menu editor: the save sends the full tree for that menu with `baseUpdatedAt`; a mismatch answers 409.
- A product in several manual collections or sections is shown normally; a product in an archived category is not listed anywhere.

## Requirements *(mandatory)*

### Functional Requirements

**Menus and navigation**
- **FR-001**: The system MUST store menus identified by a handle (`main`, `footer`) with nested items up to 3 levels, enforced in the database.
- **FR-002**: Each item MUST have a bn label, an optional en label (falls back to bn), a link of type collection, category, product, page or URL, an optional badge, and a visibility flag; targets are resolved when the page renders.
- **FR-003**: The admin MUST be able to create, edit, reorder (drag), re-nest, hide and delete items in a nested drag editor and see per-item warnings.
- **FR-004**: The storefront header MUST contain no location element, MUST show the main menu as a primary nav with a mega menu of 2 levels (keyboard operable, hover intent 150ms), and MUST offer a mobile sticky header, bottom nav (max 5 items) and drawer (admin nav items, categories drill-down, language, account).
- **FR-005a**: A `/track` page MUST accept an order number and phone, validate both client and server side, reuse the existing storefront order lookup and its rate limit, and answer every failure (unknown order, wrong phone, malformed input) with the same generic message and no timing or status difference that reveals existence; signed-in customers MUST be redirected to My orders.
- **FR-005b**: "Track order" MUST be linked from the header utility area, the mobile drawer and the footer (default `footer` menu item, also selectable as a page link in admin menus); the order confirmation page MUST show the order number with a copy button and the tracking note.
- **FR-005**: The footer MUST render the `footer` menu and the current year, with category links, not plain text.

**Categories**
- **FR-006**: Categories MUST form a forest of depth at most 3, enforced by database triggers (depth and cycle), not only the API.
- **FR-007**: The system MUST compute product counts including descendants, hide empty or archived nodes from the storefront, and warn about them in the admin.
- **FR-008**: Category slugs MUST be flat and unique; every former slug MUST redirect with 301 to the current URL; category names and descriptions MUST be stored in bn and en.
- **FR-009**: The admin MUST provide a tree view with drag reorder and move, an add child action, counts and warnings, and refuse deleting a category in use.
- **FR-010**: `/c/[...path]` MUST resolve by the last segment, redirect to the canonical path when the ancestors differ, and 404 when unknown.

**Collections**
- **FR-011**: Collections MUST be manual (ordered product list) or automated (rules over category including descendants, attribute value, price range, in stock, on discount, organic, new within N days; `match` all or any).
- **FR-012**: A collection MUST support optional inclusive `startsAt` and `endsAt` Dhaka dates, a default sort, an optional banner image, bn and en title and description, and a draft or active status.
- **FR-013**: Sort options MUST be `manual`, `best_selling`, `price_asc`, `price_desc`, `newest` and `shuffle`; shuffle MUST use a deterministic order from `hash(collectionId + dhakaDate + productId)` so pagination is stable within a day.
- **FR-014**: `/collections/[slug]` MUST render the banner, intro, seasonal tag with date range, grid with filters, sort and pagination, and related collections.

**Homepage editor**
- **FR-015**: A page MUST be an ordered list of sections `{id, type, enabled, startsAt?, endsAt?, settings, blocks}`; the section registry MUST define a Zod schema per type and a React component per type; unknown types render nothing.
- **FR-016**: The editor MUST provide a section list (drag, hide or show, schedule), an add-section picker, a settings form generated from the schema, save draft, preview via signed token, publish, discard draft, and rollback among the last 10 published versions.
- **FR-017**: Publishing MUST be atomic (one batch: insert version, prune to 10), and MUST purge the edge cache tag `home`.
- **FR-018**: The data model MUST allow other pages later (a `key` per page) but only `home` is exposed.
- **FR-019**: The old `storefront_homepage` data MUST be migrated into the first published version and the old table removed.

**Storefront, search, filters**
- **FR-020**: Routes `/c/[...path]`, `/collections/[slug]` and `/search` MUST filter, sort, count and paginate on the server and keep all state in the URL.
- **FR-021**: Filters MUST include price range, in stock, brand (attribute), organic, deals and sort; filter options and counts MUST come from the server.
- **FR-022**: The product card and grid MUST follow the UX audit (see US6), the design tokens and the type scale.
- **FR-023**: Fonts MUST be self-hosted subsets; focus and reduced-motion rules MUST be global; images MUST be sized, lazy and responsive.

**Performance, i18n, permissions**
- **FR-022a**: Checkout MUST be a single page of five labelled `fieldset` sections with a sticky summary on desktop and a collapsible summary plus sticky bottom bar on mobile, never require an account, and offer optional OTP login that prefills.
- **FR-022b**: Checkout inputs MUST show visible labels, validate on blur and on submit, accept and normalise Bangladeshi phone formats and Bangla digits, use correct `autocomplete` and `inputmode`, be 16px and at least 44px high, and guests' contact and address MAY be remembered locally (never payment fields).
- **FR-022c**: Checkout MUST show fee, ETA and free-delivery progress, a collapsible promo with applied and removed states, and for manual mobile banking numbered instructions, merchant number and exact amount with copy buttons and sender and TrxID format hints.
- **FR-022d**: Placement MUST re-validate prices and stock server side and refuse with the changed lines when the cart differs from what the shopper saw (`expectedLines`), requiring explicit confirmation; it MUST stay idempotent, show loading, and never lose the order or the idempotency key on a network error; errors MUST be human, bn and en, announced, scrolled to and focused.
- **FR-022e**: The confirmation page MUST show the number with a copy button, the `/track` link, a payment status explanation, a summary and next steps; `InitiateCheckout` and `Purchase` events MUST be unchanged.
- **FR-024**: Public list, home, menu and tree responses MUST be edge cached with tags and purged on publish, collection or menu or category edit, product edit, and out-of-stock transitions.
- **FR-025**: Every label, aria text, validation message, toast and empty state MUST exist in bn and en; admin-authored content is stored as bn and en, English optional, falling back to bn.
- **FR-026**: New admin resources MUST be added to `auth/permissions.ts` and the `requiredFor` map; the public endpoints MUST validate input with Zod and cap sizes.

### Key Entities

- **Menu**, **Menu item**: handle, nested items, bilingual labels, link type and target, visibility.
- **Category** (extended): parent, bn and en name and description, image, show-in-menu flag, status, **Category slug history**.
- **Collection**, **Collection product** (manual order), **Collection rule**: type, schedule, default sort, match mode.
- **Page**, **Page version**: key, draft JSON, published versions (last 10).
- **Section**: typed JSON inside a page draft or version (not a table).

## Success Criteria *(mandatory)*

- **SC-001**: An admin builds a 3 level menu and sees it live in under 3 minutes.
- **SC-002**: A shopper reaches any product in at most 3 taps on a phone from the home screen.
- **SC-003**: Lighthouse mobile: Performance >= 90, Accessibility >= 95, Best Practices >= 95, SEO >= 95 on home, category, collection, search and product pages; CLS <= 0.05; LCP <= 2.5s on a throttled 4G profile.
- **SC-004**: 100 percent of text and icon colour pairs meet WCAG AA; no touch target under 44px; no text under 14px for body copy.
- **SC-005**: A publish or edit is visible publicly within 5 seconds; repeated public list requests are cache hits.
- **SC-006**: A depth 4 category cannot be created by any path (UI, API, SQL).
- **SC-007**: All filter, sort and page states round-trip through the URL (copy, reload, back) with identical results.
- **SC-009**: A guest completes checkout in under 90 seconds on a phone with remembered details, and every checkout error path ends with focus on the first problem and no lost or duplicate order.
- **SC-008**: Existing checkout, order, account and admin e2e suites still pass.

## Assumptions

- Brand is the existing attribute named Brand; brand filtering and the "brand" rule use `attributes` and `attribute_values`. No new brand table.
- "Best selling" counts units on non-cancelled orders in the last 30 Dhaka days, computed from `order_items` at query time (no stored counter).
- Staff can read menus, collections and the homepage; only owners can write and publish them (new `storefront` permission), while staff keep `category` read and write. Owners can change this later in `permissions.ts`.
- Pages other than the homepage (contact, policies) stay as code routes; menus link to them by a fixed list of page keys.
- Image resizing uses Cloudflare Image Resizing (`/cdn-cgi/image`) on the storefront zone when enabled by `IMAGE_RESIZING=on`; otherwise the original R2 URL is used with the same `sizes`.
- Edge purge by tag uses the Cloudflare zone purge API with Worker secrets; when unset (local, preview) the short TTL applies.
- Wishlist, reviews, brand pages, per-page editors and testimonials are out of scope.

## Clarifications

Resolved by the owner on 2026-12-03:

- Draft or unpublished products inside manual collections are hidden on the storefront; the admin collection editor shows a "not published" tag on those rows.
- The bottom-nav Offers slot is the `showInBottomNav` flag on a `main` menu item (at most one per menu).
- Only the owner can write and publish menus, collections and the homepage; staff can only read (`storefront` permission).


## Addendum: Storefront admin editor

Admin: Online store > Storefront (`/online-store`) shows the title, a description, a "View store" link, a "Store builder" button and six KPI cards with real data from the last 30 days. The Store builder (`/online-store/builder`) holds the Home page cards, each with an Edit dialog:

- Hero and top badge: images, headline, subtitle, call to action, and the announcement bar text, link and on/off switch.
- Header navigation: at most 5 categories from the category tree, reordered with up and down buttons. The limit is enforced in the UI, the API (`NAV_CATEGORIES_MAX`) and the database.
- Collections: table (name, product count, order, type featured, seasonal or manual, shuffle, visibility, schedule); dialog to create, rename, delete, reorder, attach and detach products with a search, order products, shuffle and show on the home page.
- Basic store information: phone, WhatsApp, email, address, social links, about, mission, vision.
- Store SEO: site title, meta description, share image, keywords.

The storefront shows all of it (header navigation, hero, top badge, home collection rows, footer, contact page, metadata). Menus and Homepage no longer have their own admin pages.
