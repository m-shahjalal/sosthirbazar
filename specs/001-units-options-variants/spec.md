# Feature Specification: Units, options, attributes and variants

**Feature Branch**: `001-units-options-variants`
**Created**: 2026-12-03
**Status**: Draft
**Input**: Units of measure with conversions, a Shopify-style options library, descriptive attributes usable as storefront filters, and per-product variants with own SKU, barcode, price, compare-at price, cost per item, unit and quantity, stock, approximate-weight flag and continue-selling flag. Business rules: `specs/decisions.md`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Manage units of measure in Settings (Priority: P1)

The owner opens Settings > Units and sees units grouped by dimension (weight, volume, count) with Bangla and English names, symbol and a whole-number conversion factor to the dimension's base unit (1 kg = 1000 g, 1 litre = 1000 ml, 1 dozen = 12 pieces). The owner can add, rename and deactivate units; factor and dimension cannot change while variants use the unit.

**Why this priority**: every variant needs a unit.

**Independent Test**: add "dozen" (count, factor 12), see it in the variant unit picker, then fail to delete "kg" while variants use it.

**Acceptance Scenarios**:

1. **Given** the seeded units (g, kg, ml, litre, piece, pack), **When** the owner opens Units, **Then** each shows dimension, symbol, factor, and exactly one base unit (factor 1) per dimension.
2. **Given** a unit used by variants, **When** the owner deletes it or changes its factor, **Then** it is refused with the number of variants using it; rename and deactivate still work.
3. **Given** a staff user, **Then** they can read but not edit units.

---

### User Story 2 - Manage options and attributes in Settings (Priority: P1)

Settings > Options holds reusable variant options (Weight, Size, Pack) with ordered values. Settings > Attributes holds descriptive attributes (Brand, Origin, Organic and so on) with values. Options create variants; attributes only describe the product and feed storefront filters. Both are bilingual (bn and en).

**Why this priority**: variants and filtering both read from these libraries; keeping them separate is a stated rule.

**Independent Test**: create attribute "Origin" with value "Bangladesh", assign it to a product, and filter by it on the storefront; create option "Pack" and use it on a variant.

**Acceptance Scenarios**:

1. **Given** an option or attribute value in use, **When** the owner deletes it, **Then** it is refused; renaming updates every display.
2. **Given** a duplicate value text within one option or attribute, **Then** it is rejected.
3. **Given** an attribute flagged "use as storefront filter", **When** the storefront catalog loads, **Then** that attribute appears as a filter with counts of published products.

---

### User Story 3 - Edit variants on a product (Priority: P1)

On the product form the admin picks up to three options and values; the form generates the variant rows (all combinations, at most 100). Each row has SKU, barcode, price, compare-at price, cost per item, unit and unit quantity, stock, "approximate weight" flag, "continue selling when out of stock" switch, and status. A product with no options has one default variant. The admin also assigns attribute values to the product.

**Why this priority**: replaces the single price and stock on a product.

**Independent Test**: create "Hilsa fish" with option Weight = 900 g, 1.2 kg; set prices, mark both "approximate weight"; save, reopen, see both rows; the list shows a price range and total stock.

**Acceptance Scenarios**:

1. **Given** a new product with no options, **When** saved, **Then** exactly one default variant exists.
2. **Given** options Weight (2 values) and Pack (2 values), **When** all are selected, **Then** four rows are generated and individually removable.
3. **Given** a duplicate SKU or barcode, **Then** the row is flagged and nothing is saved.
4. **Given** the last variant, **When** deleted, **Then** refused. A variant with orders is archived instead of deleted.
5. **Given** a compare-at price below price, **Then** it is rejected.
6. **Given** more than 100 combinations or more than 3 options, **Then** the form blocks generation with a message.

---

### User Story 4 - Choose a variant and buy it on the storefront (Priority: P1)

The product page shows option selectors; price, compare-at, unit label, availability and (when flagged) an "approximate weight" note update per combination. Cart, checkout and the order page show the product name with variant title and unit label. Quantities are whole numbers. A variant with stock 0 shows "out of stock" and cannot be added, unless its continue-selling switch is on.

**Independent Test**: choose 5 kg rice, add 2, check out; the order shows "Rice - 5 kg" at that price; only that variant's stock fell.

**Acceptance Scenarios**:

1. **Given** an out-of-stock variant with continue-selling off, **Then** the button shows out of stock and add to cart is disabled; the API refuses it too.
2. **Given** continue-selling on and stock 0, **When** ordered, **Then** the order is accepted and stock goes negative by the ordered amount (backorder), and the admin sees it as out of stock with a backorder count.
3. **Given** a cart saved before this feature, **Then** it is migrated to default variants or cleared with a notice.
4. **Given** a placed order, **When** the product is later renamed or repriced, **Then** the order keeps title, unit label, price and cost of the sale.
5. **Given** a variant with its own image, **When** it is selected, **Then** the product gallery switches to that image.
6. **Given** an "approximate weight" variant, **Then** storefront, cart and order show the pack as approximate with the fixed price; no weight-based repricing happens.

---

### User Story 5 - Existing products keep working (Priority: P1)

After migration every product has one default variant with its previous SKU, barcode, price, compare-at, cost, unit and stock; the ledger and past order lines point at it; past order lines get a cost snapshot of the product cost at migration if known, else null.

**Independent Test**: run on a copy of production data; product count, total stock, stock value, order totals and ledger reconciliation match before and after.

**Acceptance Scenarios**:

1. **Given** the pre-migration database, **Then** variant count equals product count and every audit query returns no rows.
2. **Given** a product whose unit_type has no unit, **Then** the migration aborts with a guard error naming it.

### Edge Cases

- Product with options but all variants archived: hidden on storefront, warning in admin.
- Two variants of one product with the same value combination: rejected.
- Removing an option that variants use: refused until those variants are removed.
- 1 kg and 1000 g variants both exist: allowed (separate stock), warning only.
- Backorder variants cannot go below zero unless continue-selling is on; turning it off while negative keeps the stock and blocks new orders.
- Bangla and English names are both required for library entries.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST keep a managed list of units with dimension, bn/en names, symbol and integer factor to the base unit; one base unit per dimension.
- **FR-002**: The system MUST refuse to delete a unit, or change its factor or dimension, while a variant uses it.
- **FR-003**: The system MUST keep an options library (bn/en names, ordered values) and a separate attributes library (bn/en names and values, "storefront filter" flag).
- **FR-004**: A product MUST use 0 to 3 options and have at most 100 variants; it MAY carry any number of attribute values (one value per attribute).
- **FR-005**: Every product MUST have at least one variant at all times.
- **FR-006**: Each variant MUST have unique SKU, optional unique barcode, price, optional compare-at price, cost per item, unit and unit quantity, stock, approximate-weight flag, continue-selling flag (default off), status and position.
- **FR-007**: Variant title MUST be derived from option values; it is snapshotted on the order line.
- **FR-008**: Stock MUST be tracked per variant and decremented atomically when the order is placed, restored when cancelled; it cannot go below zero unless continue-selling is on.
- **FR-009**: Order quantities MUST be whole numbers.
- **FR-010**: Order lines MUST reference the variant and snapshot product name, variant title, unit label, unit price and cost per item.
- **FR-011**: The storefront MUST offer a variant picker, show out of stock when stock is 0 and continue-selling is off, and filter the catalog by attributes flagged as filters.
- **FR-012**: The cart and checkout MUST work per variant and migrate old carts.
- **FR-013**: The admin product list MUST show price range and total stock and search by any variant SKU or barcode.
- **FR-014**: The migration MUST convert every product to a default variant, guarded, with no data loss.
- **FR-015**: Settings pages require `settings.write` to edit and `settings.read` to view; variants and attribute assignment on a product require `product.write`.
- **FR-015a**: A variant MAY reference one image of its own product; the storefront MUST show that image when the variant is selected.
- **FR-016**: Stock MUST be modelled so that a second location can be added later without changing order or ledger semantics; the MVP has one location.
- **FR-017**: All strings MUST exist in bn and en.

### Key Entities

- **Unit**, **Option** and **Option value**, **Attribute** and **Attribute value**, **Product option**, **Variant**, **Order item** (with snapshots including cost).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: An admin creates a product with three variants, distinct prices and stock in under 3 minutes.
- **SC-002**: After migration every product has exactly one default variant and all audit queries return no rows.
- **SC-003**: A customer picks a variant and adds it to the cart in at most 2 taps on a phone; the price shown always equals the price charged.
- **SC-004**: Two simultaneous orders for the last unit produce one order (continue-selling off).
- **SC-005**: Storefront attribute filter results match the admin's product data in 100 percent of sampled filters.
- **SC-006**: Every screen works in Bangla and English with no untranslated string.

## Assumptions

- Staff can pick library options and attributes and edit variants; only the owner edits the libraries.
- A variant may point at one of its own product's images; the storefront switches the displayed image when that variant is selected. Variants without one show the product's primary image.
- Catch weight (price by actual weight) is out of scope; approximate packs have a fixed price.
- VAT is included in prices; no tax line.
- Single currency BDT; constitution money rules apply.
