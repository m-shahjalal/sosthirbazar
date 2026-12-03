# Feature Specification: Customer OTP login (phase 2)

**Feature Branch**: `005-customer-otp-login`
**Created**: 2026-12-03
**Status**: Draft (phase 2, spec only; not part of the MVP)
**Input**: SMS OTP login for customers that links past guest orders by phone number. MVP stays guest checkout by phone. Rules: `specs/decisions.md`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Log in with a phone number and OTP (Priority: P1)

A customer enters their phone number, receives a one-time code by SMS, enters it and is signed in. Their past guest orders with that phone number appear in "My orders".

**Independent Test**: place a guest order, then log in with the same number; the order is listed.

**Acceptance Scenarios**:

1. **Given** a valid number, **When** an OTP is requested, **Then** an SMS is sent and the form asks for the code.
2. **Given** a correct code within its lifetime, **Then** the customer is signed in; an expired or wrong code is refused with a bn/en message.
3. **Given** guest orders with that phone, **Then** they are linked to the customer record (they already share `customers.phone`).
4. **Given** repeated requests or wrong codes, **Then** limits apply (rate limit and lockout).
5. **Given** a blocked customer, **Then** login is refused.

---

### User Story 2 - Faster checkout when signed in (Priority: P2)

A signed-in customer gets name, phone and saved addresses prefilled at checkout and can view order status without the order number.

**Acceptance Scenarios**:

1. **Given** a signed-in customer, **Then** checkout prefills and orders attach to the customer.
2. **Given** guest checkout, **Then** it still works unchanged.

### Edge Cases

- SMS delivery failure: clear message and retry after a cool-down.
- Phone number changed hands: login proves possession only; no PII beyond that customer's own data is shown.
- Sessions are separate from admin sessions; customers never receive admin permissions.

## Requirements *(mandatory)*

- **FR-001**: The system MUST send a one-time code by SMS to a valid Bangladeshi number and verify it within a short lifetime and attempt limit.
- **FR-002**: Verified customers MUST get a session that is isolated from admin sessions.
- **FR-003**: Past guest orders with the same normalised phone MUST be visible to the logged-in customer with no data copy.
- **FR-004**: Requests and verifications MUST be rate limited per phone and per client.
- **FR-005**: Guest checkout MUST remain available.
- **FR-006**: SMS notifications of order status are phase 2 and use the same provider.
- **FR-007**: All strings bn and en.

### Key Entities

- **Customer session**, **OTP challenge** (hashed code, phone, expiry, attempts).

## Success Criteria *(mandatory)*

- **SC-001**: A returning customer signs in in under 30 seconds.
- **SC-002**: 100 percent of past guest orders of that phone are listed after login.
- **SC-003**: OTP brute force is blocked by limits.

## Assumptions

- Implementation approach (Better Auth phone number plugin or custom) is chosen at planning time.
- Depends on 004 rate limiting. The SMS provider is chosen in phase 2.
