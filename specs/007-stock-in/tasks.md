# Tasks: Stock in

## Phase 1: Cleanup
- [X] T001 Remove purchase orders, suppliers, receipts: schema, migration, API module, permissions, web routes, components, nav, i18n
- [X] T002 Restore the MVP Inventory page; drop the empty Unavailable, Committed, Incoming columns; localize headers

## Phase 2: Stock in
- [X] T003 `POST /admin/inventory/stock-in` (quantity, optional cost, note, atomic)
- [X] T004 `/products/stock-in` page: scan/search field, lines, paste, note, local draft, result view
- [X] T005 Products list header buttons (Stock in, Inventory, Adjust stock); Stock in on the Inventory page
- [X] T006 Sidebar: Products as a plain link
- [X] T007 i18n bn and en; unit tests for paste parsing and draft storage

## Phase 3: Verify
- [X] T008 typecheck and tests of every package; fresh and existing local migrations
- [X] T009 E2E in the browser, light and dark (specs/007-stock-in/screens)
