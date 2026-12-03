# Feature Specification: Payment options

**Feature Branch**: `003-payment-options`
**Created**: 2026-12-03
**Status**: Draft
**Input**: Settings for COD and manual mobile banking (bKash, Nagad, Rocket, configurable); checkout capture of sender number and TrxID; admin verification; duplicate TrxID rejection; optional fee line; failed payment leads to COD switch or cancel. No gateway. Rules: `specs/decisions.md`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Configure payment methods (Priority: P1)

Settings > Payment lists COD (built in) and manual methods. Each manual method has bn/en name, enabled switch, merchant number, account type (personal, agent, merchant), bn/en instructions, sort order and an optional fee (percentage or fixed taka), off by default. The owner can add methods.

**Independent Test**: add "Rocket" with number, type and both instructions; it appears and can be disabled.

**Acceptance Scenarios**:

1. **Given** seeded COD, bKash, Nagad, **Then** all list with state; Rocket is available disabled.
2. **Given** a method with payments, **When** deleted, **Then** it is disabled instead.
3. **Given** an enabled manual method without number or both instruction texts, **Then** saving is rejected.
4. **Given** staff, **Then** they can view but not change payment settings.
5. **Given** fee type "none" (default), **Then** no fee applies and the store absorbs it.

---

### User Story 2 - Pay at checkout (Priority: P1)

Checkout lists enabled methods. COD changes nothing. A manual method shows merchant number, account type, instructions in the current language and the exact amount to send, and requires the sender number and TrxID. When the method has a fee, the summary shows it as a separate line and the amount to send includes it.

**Independent Test**: bKash, sender 01712345678, TrxID "9AB3XK21": confirmation shows "Payment pending verification".

**Acceptance Scenarios**:

1. **Given** fee 1.5 percent and total 1,000 taka, **Then** the fee line is 15 taka and the amount to send 1,015.
2. **Given** an invalid sender number or empty TrxID, **Then** field errors show and no order is created.
3. **Given** a TrxID already used for that method, **Then** it is rejected and no order is created.
4. **Given** a disabled method submitted directly, **Then** the API refuses it.
5. **Given** no fee configured, **Then** no fee line appears.

---

### User Story 3 - Verify payment and handle failure (Priority: P1)

On the order detail the Payments card shows method, sender number, TrxID, expected amount and status. The admin marks a pending manual payment paid or failed (optional note). The order cannot be confirmed while a manual payment is unverified. When a payment is failed, the admin can switch the order to COD (a new COD charge replaces it, the failed row stays in history) or cancel the order (stock restored).

**Independent Test**: place a bKash order, try to confirm (blocked), mark paid, confirm; place another, mark failed, switch to COD, confirm.

**Acceptance Scenarios**:

1. **Given** a pending manual payment, **When** confirm is attempted, **Then** it is refused with a clear message.
2. **Given** pending, **When** marked paid, **Then** status is paid with time and actor, and the order can be confirmed.
3. **Given** failed, **When** "Switch to COD" is chosen, **Then** a pending COD charge for the order total (without the manual fee) exists, the order total drops the manual fee, and the order can be confirmed.
4. **Given** failed, **When** the order is cancelled, **Then** stock is restored and the cancel is recorded.
5. **Given** COD, **When** delivered, **Then** collection works as today.
6. **Given** a paid payment, **When** the order is refunded, **Then** the existing refund flow applies.

---

### User Story 4 - Duplicate protection (Priority: P2)

A TrxID is unique per method across all orders (including failed), ignoring case and surrounding spaces.

**Independent Test**: submit the same ID twice with different case; the second is rejected.

### User Story 5 - Dashboard of orders awaiting verification (Priority: P2)

The admin dashboard has a card listing orders with a pending manual payment (order number, customer, method, TrxID, amount, age), each linking to the order detail, oldest first.

**Independent Test**: place two bKash orders; both appear; after marking one paid it leaves the list.

**Acceptance Scenarios**:

1. **Given** pending manual payments, **Then** the card lists them oldest first with a count.
2. **Given** none, **Then** the card shows an empty state in bn and en.

### Edge Cases

- Fee changes later: orders keep their fee.
- Method renamed or number changed: past orders keep the name and number shown at order time.
- Customer abandons after placing: order stays pending; admin may cancel.
- Zero-total order: payment not required, manual methods hidden.
- No enabled method: checkout shows none and Settings warns.
- TrxID normalised to upper case without spaces.
- Switching to COD removes the manual fee from the total (the fee is only for the manual method).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST keep a configurable list of methods: COD plus manual mobile banking.
- **FR-002**: A manual method MUST have bn/en name, merchant number, account type, bn/en instructions, optional fee (percentage or fixed, default none), enabled flag, sort order.
- **FR-003**: Methods with payment history MUST be disabled, never deleted.
- **FR-004**: Checkout MUST list enabled methods and, for manual ones, show number, type, instructions and exact amount.
- **FR-005**: Manual methods MUST require a valid Bangladeshi sender number and a TrxID at checkout.
- **FR-006**: The fee MUST be computed on the server at placement, shown as its own line, stored as a sale fact and included in the total; default is no fee.
- **FR-007**: A TrxID MUST be unique per method, race-safe in the database.
- **FR-008**: The admin MUST mark a pending manual payment paid or failed, with note, actor and time.
- **FR-009**: An order with an unverified (pending) manual payment MUST NOT be confirmable.
- **FR-010**: For a failed manual payment the admin MUST be able to switch the order to COD or cancel it.
- **FR-011**: Payment status and method on the order MUST remain derived from payment rows.
- **FR-012**: Payments MUST snapshot method name and merchant number at placement.
- **FR-013**: No gateway calls are made.
- **FR-014**: The API MUST reject disabled or unknown methods.
- **FR-015**: All strings in bn and en; instructions authored in both.
- **FR-015a**: Unverified manual payments MUST NOT auto-cancel; the dashboard MUST list orders awaiting verification.
- **FR-016**: Permissions: `settings.write` to configure, `order.write` to verify, switch or cancel.

### Key Entities

- **Payment method**, **Payment** (charge or refund; for manual charges sender number, normalised TrxID, verifier, verification time, note, snapshots).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A customer completes a bKash order with sender and TrxID in under 90 seconds on a phone.
- **SC-002**: An admin verifies a payment in at most 3 clicks from the order detail.
- **SC-003**: 0 duplicate TrxIDs per method, including under simultaneous submission.
- **SC-004**: 0 orders confirmed with an unverified manual payment.
- **SC-005**: Totals, fee and payment status agree in checkout, confirmation, admin and invoice.

## Assumptions

- One manual charge for the full total; partial payments out of scope.
- The admin checks the TrxID against the merchant account outside the system.
- Fee base is the order total including delivery; COD has no fee.
- Prices are VAT-inclusive; the fee is not a tax.
- Unverified manual payments never auto-cancel; only an admin cancels the order. The dashboard lists the orders waiting for payment verification.
