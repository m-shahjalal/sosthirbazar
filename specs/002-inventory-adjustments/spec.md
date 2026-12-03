# Feature Specification: Inventory adjustments

**Feature Branch**: `002-inventory-adjustments`
**Created**: 2026-12-03
**Status**: Draft
**Input**: Remove the +/- stock buttons from the products list; adjust stock from the product/variant detail and a bulk Inventory view with a required reason and note; low-stock threshold per variant and a low-stock filter; barcode scan lookup on the Inventory page. Rules: `specs/decisions.md`. Depends on 001 (stock lives on variants).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Adjust stock from the variant (Priority: P1)

On the product detail each variant row shows "On hand". "Adjust" opens a dialog: change (plus or minus) or counted quantity, a required reason (received, damaged, expired, correction, count) and an optional note up to 500 characters. The new quantity shows at once and the movement appears in the variant history with reason, note, delta, time and actor.

**Why this priority**: the only supported way to change stock by hand.

**Independent Test**: adjust +20 "received" with note "Supplier X"; on hand updates and history lists it.

**Acceptance Scenarios**:

1. **Given** 5 on hand, **When** -2 "damaged" is saved, **Then** on hand is 3 and a ledger row -2 "damaged" exists.
2. **Given** reason "count" and counted 12 with 9 on hand, **Then** a +3 movement is recorded.
3. **Given** a negative change larger than on hand, **Then** it is refused showing the available quantity.
4. **Given** no reason, **Then** the form errors and nothing is saved.
5. **Given** reason "received" with a negative number (or "damaged"/"expired" with a positive one), **Then** it is rejected.

---

### User Story 2 - Bulk Inventory view with barcode scan (Priority: P1)

The Inventory page lists variants (product, variant title, SKU, barcode, on hand, threshold, level) on the standard list controls. A scan field accepts scanner input (a barcode followed by Enter): it finds the variant, scrolls to and highlights its row, and focuses its "counted" cell; an unknown barcode shows a bilingual "not found" message. The admin edits counted or added quantities for many rows, picks one reason and note, and saves once; all changes apply together or none.

**Independent Test**: scan three barcodes, type counts, save with reason "count"; three movements exist and the list shows the new numbers.

**Acceptance Scenarios**:

1. **Given** several edits, **When** saved, **Then** one batch writes all ledger rows and quantities atomically.
2. **Given** one row would go negative, **Then** nothing is saved and that row is highlighted.
3. **Given** a scanned barcode that exists, **Then** the row is focused within one second and scanning it again increments nothing by itself (the admin types the count).
4. **Given** unsaved edits, **When** navigating away, **Then** a warning appears.

---

### User Story 3 - Low-stock threshold and filter (Priority: P2)

Each variant has a low-stock threshold (default 10). The stock facet (in, low, out) is available on the products list and Inventory view; summaries count low and out variants by each variant's own threshold. A product matches the low filter when any variant is low or out.

**Independent Test**: threshold 3, on hand 5 is "in stock"; adjust to 3 and it is "low".

**Acceptance Scenarios**:

1. **Given** on hand <= threshold and > 0, **Then** level is low; on hand <= 0 is out; else in.
2. **Given** a variant with continue-selling on and negative stock, **Then** it shows out with the backorder quantity.

---

### User Story 4 - Products list is read-only for stock (Priority: P1)

The list shows stock and level but has no control that changes stock; a row action "Adjust stock" opens the product's variants section.

**Independent Test**: the list contains no stock-changing control.

### Edge Cases

- Two admins adjust at once: deltas add, a negative result is refused.
- Order-driven reasons (order, cancel, refund) are never offered for manual entry.
- Adjusting an archived variant is allowed.
- Note over 500 characters is rejected.
- Barcode scanned that belongs to an archived variant: found, flagged archived.
- Owner and staff may both adjust (product.write); there are no other roles.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The products list MUST NOT offer any stock-changing control.
- **FR-002**: A manual adjustment MUST carry a reason (received, damaged, expired, correction, count) and an optional note (500 characters).
- **FR-003**: Sign rules: received positive; damaged and expired negative; correction any sign; count recorded as the difference to the counted quantity.
- **FR-004**: An adjustment MUST NOT make on hand negative and MUST write ledger rows and quantities in one batch.
- **FR-005**: Each adjustment MUST record the acting user.
- **FR-006**: A bulk adjustment of up to 200 variants MUST be atomic.
- **FR-007**: Each variant MUST have a low-stock threshold (integer >= 0); the level is derived.
- **FR-008**: Products list and Inventory MUST support the stock facet on the server list contract.
- **FR-009**: The product detail MUST show a variant's movement history.
- **FR-010**: The Inventory page MUST support barcode lookup via scanner input and via a lookup endpoint; the barcode is also searchable in `q`.
- **FR-011**: The reconciliation endpoint MUST report no mismatches after any adjustment.
- **FR-012**: All strings in bn and en, reason names included.

### Key Entities

- **Variant stock** (on hand, threshold, continue-selling from 001), **Stock movement** (delta, reason, note, actor, time).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: An admin records a delivery of 20 variants in one bulk save in under 2 minutes; with a scanner, a 20-item count in under 3 minutes.
- **SC-002**: No path changes stock without a reason; reconciliation shows 0 mismatches after the end-to-end run.
- **SC-003**: The low filter returns exactly the variants at or below their own threshold.
- **SC-004**: Concurrent adjustments never produce negative stock.

## Assumptions

- Default threshold 10 for all variants (today's hard-coded limit). Past movements show no actor.
- One location; the ledger and variant stock are structured so location can be added later.
- Scanners type the code and press Enter (keyboard wedge); no camera scanning in the MVP.
- Staff may use every reason.
