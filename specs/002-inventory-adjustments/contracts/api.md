# Contracts: Inventory adjustments

Permission: `product` (read for GET, write for POST). Money is returned in taka. `requiredFor` maps the `inventory` and `variants` segments.

## GET /admin/inventory
List contract. Query: `page, pageSize, sort (name, sku, onHand, threshold), q (product name, SKU, barcode), level (in,low,out), category, status`.
Row: `variantId, productId, productName, titleBn, titleEn, sku, barcode, categoryName, onHand, lowStockThreshold, continueSelling, level, status`.
Response `{ rows, total, all, facets: { level, category, status }, summary: { units, value, low, out } }` (summary over active variants; low and out count variants).

## POST /admin/inventory/adjustments
Body:
```json
{ "reason": "received|damaged|expired|correction|count",
  "note": "string up to 500, optional",
  "items": [ { "variantId": "...", "delta": 20 } , { "variantId": "...", "counted": 12 } ] }
```
Rules: reason is required; each item has `delta` (non-zero) or `counted` (>= 0, only with reason `count`); 1 to 200 items; no duplicate variant; sign rules per reason (received positive, damaged and expired negative, correction any). 200 -> `{ items: [{variantId, onHand, delta}] }` (a count equal to on hand writes no movement and is omitted from the ledger, still listed with delta 0). 400 `REASON_SIGN`, `DUPLICATE_VARIANT`, shape errors; 404 unknown variant; 409 `{ error, code: "STOCK_BELOW_ZERO", shortages: [{variantId, onHand}] }` when a result would be negative; nothing is written then.

## GET /admin/inventory/lookup?barcode=...
Returns `{ row }` (the Inventory row) or 404 `{ error, code: "BARCODE_NOT_FOUND" }`. Exact match after trimming, case-insensitive. Archived variants are found (`status: "archived"`).

## GET /admin/products/{id}/stock-movements
Existing from 001, `?variantId&page&pageSize`. Rows gain `actorName` (null for past rows and order-driven rows).

## Variant body (PUT /admin/products/{id}, POST /admin/products)
`lowStockThreshold` integer 0 to 1,000,000, optional; new variants default to 10, omitted on update keeps the stored value.

## Removed
`PATCH /admin/variants/{id}/stock`. Callers: `ReceiveStockDialog` and `StockCard` in the web app (both replaced) and the scratchpad e2e scripts.
