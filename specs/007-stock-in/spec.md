# Feature Specification: Stock in

**Feature Branch**: `007-stock-in`
**Created**: 2026-12-04
**Status**: Implemented
**Input**: A simple, Belmonte-style stock in: one page to receive a delivery. No purchase orders, suppliers or receipts (owner decision, `specs/decisions.md` 007). Builds on 002 (stock ledger).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Receive a delivery on one page (Priority: P1)
On `/products/stock-in` the admin scans a barcode or searches by name or SKU to add variants, sets a quantity (and optionally a cost per item) per line, adds a note and submits once.
**Acceptance**: 1. Enter on a typed code adds the variant with that exact barcode or SKU; arrow keys and Enter pick from the suggestions. 2. Adding the same variant again adds 1 to its quantity. 3. Every quantity must be 1 or more; the submit says so otherwise. 4. One submit writes one `received` ledger row per variant and the new stock in one atomic batch. 5. A cost entered on a line becomes the variant's cost; lines without a cost keep theirs. 6. The result shows old and new on hand per variant.

### User Story 2 - Paste lines (Priority: P2)
"Paste lines" accepts one item per line: a barcode or SKU, then an optional quantity (comma, tab or space).
**Acceptance**: 1. The panel says how many lines it read. 2. Repeated codes are merged. 3. Codes that match no variant are listed and left out.

### User Story 3 - Draft kept locally (Priority: P2)
The lines and note are saved in the browser as the admin works.
**Acceptance**: 1. Coming back offers Continue or Discard. 2. A successful submit or Discard clears the draft.

### User Story 4 - Entry points (Priority: P1)
The sidebar has Products as a plain link. The Products list header has Stock in, Inventory and Adjust stock; the Inventory page header has Stock in. Products stays highlighted on the sub-pages.
**Acceptance**: 1. Adjust stock (pick a variant, then damaged, expired, count, correction or received) works as before. 2. The Inventory page is the MVP page, without the empty Unavailable, Committed and Incoming columns.

### Edge cases
- A result below zero is not possible for stock in (quantities are positive). A variant appears once per submit.
- People without `product.write` see no Stock in button and get a forbidden page on the route.
