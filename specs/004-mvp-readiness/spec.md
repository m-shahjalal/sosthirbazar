# Feature Specification: MVP readiness

**Feature Branch**: `004-mvp-readiness`
**Created**: 2026-12-03
**Status**: Draft
**Input**: Order idempotency key; rate limits on public endpoints; customers list and detail; admin-created phone orders; invoice print; admin order line editing before confirmation; partial line returns with restock or damaged choice; gross profit report; production configuration. Rules: `specs/decisions.md`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Safe order placement (Priority: P1)

A double tap or a retry after a network drop creates one order. The storefront sends a key per attempt; a repeat with the same key returns the original order.

**Independent Test**: send the same placement twice with one key; one order exists.

**Acceptance Scenarios**:

1. **Given** key K already used, **When** the same body arrives, **Then** the original order is returned (200) and stock is deducted once.
2. **Given** key K with a different body, **Then** 409.
3. **Given** no key, **Then** the API rejects the placement.
4. **Given** a key older than 24 hours, **Then** it may be reused.

---

### User Story 2 - Public endpoint rate limits (Priority: P1)

Order placement, discount validation and order lookup are limited per client and, for ordering, per phone. Limited requests get 429, a retry time and a bn/en message.

**Independent Test**: exceed the limit from one client; the excess gets 429; a normal shopper is unaffected.

**Acceptance Scenarios**:

1. **Given** the limit exceeded, **Then** 429 with `Retry-After` and a translated message in the storefront.
2. **Given** the window passes, **Then** requests succeed.

---

### User Story 3 - Customers list and detail (Priority: P2)

A Customers page (list contract; search name or phone; facets status, has orders) and a detail page with contact, addresses, order history, order count, lifetime spend (net of cancelled, refunded and returned lines), last order, and block or unblock.

**Independent Test**: find a customer by phone, open detail, block them; their next order is refused.

**Acceptance Scenarios**:

1. **Given** customers with orders, **Then** count and spend are correct and sortable on the server.
2. **Given** a blocked customer, **When** they order, **Then** it is refused.

---

### User Story 4 - Phone orders created by admin (Priority: P2)

"Create order" in Orders lets staff find or create a customer, add variants with whole-number quantities, pick zone and address, apply a promo, choose COD or a manual method (with TrxID), add notes, and place the order with channel "phone". Stock, ledger, discount limits and totals follow storefront rules.

**Independent Test**: create a phone order with two items; it shows channel phone and stock decreased.

**Acceptance Scenarios**:

1. **Given** insufficient stock (continue-selling off), **Then** refused naming the item.
2. **Given** a staff user, **Then** it succeeds and the actor is on the first order event.
3. **Given** a blocked customer, **Then** refused.

---

### User Story 5 - Edit order lines before confirmation (Priority: P2)

On a pending order the admin can change quantities, remove lines, and add variants. Stock and totals are recalculated in one transaction (stock released or taken accordingly, discount limits and minimums re-evaluated), the delivery fee is repriced from the zone, and the change is recorded as an order event with a before and after summary and actor. After confirmation, lines can no longer be edited.

**Independent Test**: reduce a line from 3 to 2 and add another item; stock and total update, an event shows the edit; confirmed orders show no edit controls.

**Acceptance Scenarios**:

1. **Given** a pending order, **When** quantity goes 3 to 2, **Then** one unit returns to stock with a ledger row and the total recalculates.
2. **Given** an added variant with insufficient stock, **Then** the edit is refused and nothing changes.
3. **Given** an applied promo that no longer qualifies after the edit, **Then** the admin is warned with the reason and, only after confirming, the promo is removed and the removal is recorded in the order events.
4. **Given** a manual payment already pending for the old total, **Then** the expected amount updates and the admin sees it.
5. **Given** a confirmed or later order, **Then** line edits are refused.
6. **Given** an edit that removes every line, **Then** refused (cancel instead).

---

### User Story 6 - Partial returns by line (Priority: P2)

On a delivered order the admin records a return: picks lines and quantities (up to what was sold and not yet returned), and for each chooses "restock" (stock increases, ledger reason refund) or "damaged" (no stock increase; recorded as a write-off). A refund payment is created for the returned value. The order shows its returns, and reports reflect them.

**Independent Test**: return 1 of 3 units of a line as damaged and 1 as restocked; stock rises by 1 only; refund equals 2 units' price.

**Acceptance Scenarios**:

1. **Given** a delivered order, **When** a return of 1 unit with "restock" is saved, **Then** variant stock +1 and a refund row for that line's value exist.
2. **Given** "damaged", **Then** no stock change and a damaged disposition is recorded.
3. **Given** quantities exceeding sold minus returned, **Then** refused.
4. **Given** a promo on the order, **Then** the suggested refund of a line is its price less its proportional share of the discount; the delivery fee is refunded only when the whole order is returned; the admin can override the refund amount (override and reason recorded).
5. **Given** all units returned, **Then** the order payment status shows refunded via the existing derivation.

---

### User Story 7 - Gross profit report (Priority: P2)

Reports shows gross profit for a Dhaka date range: revenue (VAT-inclusive, net of discounts and returns), cost of goods (snapshotted cost per item times quantity sold, net of restocked returns), gross profit and margin; by day, by product and by category. Orders without a cost snapshot are counted separately and excluded from margin.

**Independent Test**: sell items with known cost; report profit equals revenue minus cost to the paisa; a restocked return reduces both.

**Acceptance Scenarios**:

1. **Given** delivered orders in range, **Then** profit equals sum of (unit price minus unit cost) times quantity less discounts, per the stated definition.
2. **Given** orders cancelled, **Then** they are excluded.
3. **Given** migrated order lines with null cost, **Then** they appear in a "cost unknown" count and are excluded.
4. **Given** a damaged return, **Then** its cost is a loss (cost stays, revenue refunded).

---

### User Story 8 - Invoice print (Priority: P2)

"Print invoice" on an order opens a clean page (A4 and 80 mm receipt friendly) with store profile, order number, Dhaka date, customer, address, lines with variant titles and units, subtotal, discount, delivery fee, payment fee, total (VAT included, no tax line), payment method and status, in the admin's language.

**Independent Test**: print preview shows totals identical to the order detail.

**Acceptance Scenarios**:

1. **Given** an order, **Then** the page has no navigation and the print dialog works.
2. **Given** Bangla, **Then** numerals, money and labels render without missing glyphs.
3. **Given** a cancelled order, **Then** a clear "Cancelled" mark appears.
4. **Given** the invoice, **Then** it does not show a delivery time slot (delivery time is the zone ETA).

---

### User Story 9 - Production configuration (Priority: P1)

Documented, repeatable deployment: Worker secrets, domains and CORS/auth origins, R2 bucket and public host, remote D1 migration steps (README runbook), pre-launch checklist.

**Independent Test**: following the checklist on a fresh staging yields admin login, a storefront order and an image upload.

**Acceptance Scenarios**:

1. **Given** a missing required secret, **When** the API starts, **Then** it fails fast naming the variable.
2. **Given** production, **Then** only the admin and storefront origins are allowed.

### Edge Cases

- Idempotency key reused while the first request runs: 409 "in progress", never two orders.
- Rate limit under shared mobile NAT: per IP and per phone limits so one bot does not lock out a neighbourhood.
- Line edit and customer payment race: the edit batch is guarded on `order_status = 'pending'`.
- Return on an order with a COD payment never collected: nothing to refund; the return only records stock disposition.
- Returned quantity across several returns on one line cannot exceed the sold quantity.
- Customer detail with thousands of orders: history paged on the list contract.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Order placement MUST require an idempotency key and return the original result for an identical repeat within 24 hours; a different body gets 409; concurrent repeats create one order.
- **FR-002**: Public order, validate and lookup endpoints MUST be rate limited per client and per phone; excess returns 429 with `Retry-After`.
- **FR-003**: The admin MUST have a customers list (list contract) and detail with addresses, orders, count, net spend; block and unblock require `order.write`.
- **FR-004**: The admin MUST create phone orders using the same placement rules; the actor is recorded on the first event.
- **FR-005**: The admin MUST edit lines of a pending order (quantity, remove, add) with atomic stock and total recalculation, delivery fee repricing, and an order event recording actor and before/after.
- **FR-006**: Line edits MUST be refused after confirmation.
- **FR-007**: The admin MUST record partial returns per line with quantity and disposition (restock or damaged); restock adds stock with a ledger row; both create a refund for the returned value.
- **FR-007a**: The refund MUST default to line price less proportional discount share; delivery fee only on whole-order return; the admin MAY override the amount.
- **FR-007b**: Removing a promo because of a line edit MUST need admin confirmation and MUST be recorded in the order events.
- **FR-010a**: The store profile MUST have an optional BIN/VAT number printed on invoices only when set.
- **FR-008**: Returned quantity per line MUST NOT exceed sold quantity.
- **FR-009**: Order lines MUST carry cost per item snapshotted at sale time; the gross profit report MUST derive revenue, cost and profit from snapshots in Dhaka-date ranges, net of cancellations and returns.
- **FR-010**: Admin MUST print an invoice for any order whose totals equal the order detail; prices are VAT-inclusive with no tax line.
- **FR-011**: Delivery time MUST be the zone ETA; the time-slot field MUST be removed from the order flow and data.
- **FR-012**: The API MUST validate required configuration at startup and refuse to serve without production secrets.
- **FR-013**: Deployment documentation MUST list secrets, variables, domains, deploy order and link the README runbook.
- **FR-014**: Permissions: order edits, returns and phone orders need `order.write`; the profit report needs `report.read` (owner and staff, as today).
- **FR-015**: All strings in bn and en.

### Key Entities

- **Idempotency record**, **Customer** (derived stats), **Order edit** (an order event), **Order return** and **Return line** (order item, quantity, disposition), **Order item cost snapshot**, **Profit report row** (derived).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100 identical parallel placements create exactly one order.
- **SC-002**: A scripted burst over the limit is blocked while a normal order flow is never blocked.
- **SC-003**: A phone order for 3 items takes under 2 minutes.
- **SC-004**: After any line edit or return, ledger reconciliation shows 0 mismatches and order totals equal item sums.
- **SC-005**: Gross profit matches a hand calculation to the paisa on a 20-order sample.
- **SC-006**: Invoice totals equal the order detail for 100 percent of sampled orders.
- **SC-007**: A new engineer deploys staging from the docs in under 1 hour.

## Assumptions

- Idempotency records live 24 hours.
- Rate limits: placement 5 per 10 minutes per client and 5 per hour per phone; validate 30 per minute; lookup 20 per minute.
- Phone orders have no price or delivery fee override; promos and zone fees apply as for the storefront.
- Roles are owner and staff only.
- The store profile has an optional BIN/VAT number; the invoice prints it only when set, with no tax line.
- On a whole-order return the suggested refund is everything the customer paid for the order (lines less discount, delivery fee, payment fee); the admin can override it.
- Depends on 001 (variants, cost snapshot), 002 (stock) and 003 (methods); US1, US2, US3, US9 can be built first.
