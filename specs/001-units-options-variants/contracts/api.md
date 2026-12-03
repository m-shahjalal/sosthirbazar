# Contracts: Units, options and variants

All admin routes under `/admin`, JSON, money in taka, Zod-validated, OpenAPI registered. Errors: `{ error, code? }` with 400, 403, 404, 409.

## Settings (permission `settings`)

| Method and path | Purpose |
| --- | --- |
| GET `/admin/settings/units` | list contract; facet `dimension`; row: id, dimension, code, nameBn, nameEn, symbolBn, symbolEn, factor, status, usedBy |
| POST / PATCH / DELETE `/admin/settings/units[/:id]` | 409 when `usedBy > 0` and factor/dimension change or delete |
| GET `/admin/settings/options` | list contract; each row includes `values: [{id, labelBn, labelEn, sortOrder, usedBy}]` |
| POST / PATCH / DELETE `/admin/settings/options[/:id]` and `/values/:valueId` | 409 when a value is used by a variant |

## Products (permission `product`)

- GET `/admin/products` (list contract). Row: id, name, category, status, imageUrl, `variantCount`, `priceMin`, `priceMax`, `stockTotal`, `stockLevel`. Facets: status, category, stock. `q` searches name, category, any variant SKU or barcode.
- GET `/admin/products/:id` -> `{ product: { ..., options: [{optionId, valueIds}], variants: [{id, sku, barcode, price, compareAtPrice, costPrice, unitId, unitQuantity, stockQuantity, status, position, title, optionValues: [{optionId, valueId}]}] } }`
- POST `/admin/products` and PUT `/admin/products/:id`: body carries `options` and `variants` (replace semantics keyed by variant id; omitted variants with orders are archived, without orders deleted). One D1 batch. 400 for a duplicate combination, 409 for a SKU or barcode taken.
- PATCH `/admin/variants/:id/stock` replaces `/admin/products/:id/stock` (detailed in spec 002).

## Attributes (permission `settings`)
- GET/POST/PATCH/DELETE `/admin/settings/attributes[/:id]` and `/values/:valueId`; list contract; row has `isFilter`, `values`, `usedBy`; 409 when a value is used.
- Product body gains `attributes: [{ attributeId, valueId }]`.

## Storefront (public)

- GET `/storefront/products` row gains `priceFrom`, `hasVariants`, `inStock`.
- GET `/storefront/products/:slug` -> `product.options: [{id, nameBn, nameEn, values}]`, `product.variants: [{id, title, price, compareAtPrice, unitLabel, inStock, optionValues}]`.
- POST `/storefront/orders` and POST `/storefront/discounts/validate`: items are `[{ variantId, quantity }]`; `productId` is rejected after the release. Response order lines include `variantTitle`.

- GET `/storefront/products?attr=...` filters by attribute values; response `facets.attributes` lists filterable attributes with counts.
- Variant objects add `approximateWeight`, `continueSelling`, `inStock` (true when stock > 0 or continueSelling).
- Admin variant objects add `approximateWeight`, `continueSelling`.
- Variant objects (admin and storefront) add `imageId` and, on the storefront, `imageUrl` (null falls back to the product primary image). Deleting a product image that a variant uses clears that reference.
