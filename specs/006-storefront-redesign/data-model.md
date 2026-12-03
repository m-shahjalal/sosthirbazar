# Data Model: Storefront redesign

One generated migration `<timestamp>_storefront_redesign.sql` (`drizzle-kit generate --name storefront_redesign`) on top of the squashed baseline `20261203132123_gorgeous_mongoose.sql` and the 005 migration `20261203132906_customer_otp_login.sql`. It is reviewed by hand and never edits an existing migration or snapshot. Timestamps are ISO 8601 UTC (`Z`); schedule dates are Dhaka calendar dates `YYYY-MM-DD` (constitution III). Enumerations are `TEXT` with `CHECK (col IN (...))` built from the same `as const` array as the TypeScript type. New schema files: `menu.schema.ts`, `collection.schema.ts`, `page.schema.ts`; `category.schema.ts` is extended.

Migration order: (1) `ALTER TABLE categories ADD COLUMN` (additive, no rebuild), (2) `CREATE TABLE` for the new tables, indexes and triggers, (3) data migration of `storefront_homepage` into `page_versions`, guarded by `CHECK (ok = 0)` inserts, (4) `DROP TABLE storefront_homepage` (no children, so no cascade risk on D1). Rehearse on a copy of the local D1 first (`scratchpad/before-006.sqlite`).

## `categories` (extended)

| Column | Change | Notes |
| --- | --- | --- |
| `name` | kept | The bn name (the admin's current text). |
| `name_en` | ADD TEXT NULL | CHECK `name_en IS NULL OR length(trim(name_en)) BETWEEN 1 AND 80`. Falls back to `name`. |
| `description_en` | ADD TEXT NULL | `description` stays the bn text. |
| `show_in_menu` | ADD INTEGER NOT NULL DEFAULT 1 | Whether an L1 node appears in the mega menu rail. CHECK in (0,1). |
| `cover_image` | kept | Used as the category tile and menu promo image. |

`parent_id` stays `ON DELETE SET NULL`; deleting a category with children is refused by trigger `categories_no_delete_with_children` and by the API (409), because SET NULL would silently promote the subtree to the top level. New index `idx_categories_parent_sort ON (parent_id, sort_order)`.

### Depth and cycle triggers (no stored depth)

Depth is derived, not stored (principle I), with self-joins over at most 3 levels, which is sound because depth is capped at 3. SQLite triggers cannot contain CTEs, so the unrolled form is used.

- `categories_depth_insert` (BEFORE INSERT) and `categories_depth_update` (BEFORE UPDATE OF `parent_id`):
  - abort `CATEGORY_TOO_DEEP` when the parent's parent already has a parent (the node would be depth 4), or when the node has children and the parent already has a parent (children would be depth 4), or when the node has grandchildren and the parent is non-null (grandchildren would be depth 4).
  - abort `CATEGORY_CYCLE` when `NEW.parent_id = NEW.id`, or the parent or the parent's parent equals `NEW.id`.
- `categories_slug_history_guard` (BEFORE INSERT and UPDATE OF `slug`): aborts when the slug is in `category_slug_history` for a different category.

The API diagnoses a failed batch from the data (walks the parent chain), not from error text, and maps it to 400 `CATEGORY_TOO_DEEP` or `CATEGORY_CYCLE`.

Descendant sets are computed with one 3 level join on `(id, parent_id)` and used as `products.category_id IN (...)`. No closure table is needed at this scale (a few hundred categories); the tree is cached at the edge.

## `category_slug_history` (new)

| Column | Type | Notes |
| --- | --- | --- |
| `slug` | TEXT PK | A former slug. `slugRule` CHECK. Trigger aborts when it equals a live `categories.slug` of another category. |
| `category_id` | TEXT NOT NULL | FK `categories.id` ON DELETE CASCADE. Index `idx_category_slug_history_category`. |
| `created_at` | TEXT NOT NULL | Default now. |

Written in the same `db.batch` as the slug update. If a category returns to a former slug, its history row is deleted in the same batch.

## `menus` (new)

| Column | Type | Notes |
| --- | --- | --- |
| `id` | TEXT PK | UUID. |
| `handle` | TEXT NOT NULL UNIQUE | CHECK in (`main`, `footer`) from `menuHandles`. Both rows are seeded by the migration; `main` is empty and `footer` is seeded with one item: label bn `অর্ডার ট্র্যাক করুন`, en `Track order`, `link_type = 'page'`, `page_key = 'track'`. |
| `title` | TEXT NOT NULL | Admin label, 1 to 60. |
| `updated_at` | TEXT NOT NULL | Optimistic concurrency token (`baseUpdatedAt`). |

## `menu_items` (new)

| Column | Type | Notes |
| --- | --- | --- |
| `id` | TEXT PK | UUID. |
| `menu_id` | TEXT NOT NULL | FK `menus.id` ON DELETE CASCADE. |
| `parent_id` | TEXT | FK `menu_items.id` ON DELETE CASCADE (deleting an item deletes its subtree, confirmed in the UI). |
| `sort_order` | INTEGER NOT NULL DEFAULT 0 | Order among siblings. |
| `label_bn` | TEXT NOT NULL | CHECK `length(trim) BETWEEN 1 AND 40`. |
| `label_en` | TEXT | NULL falls back to bn; same length check. |
| `badge_bn`, `badge_en` | TEXT | Optional, at most 12 characters. |
| `link_type` | TEXT NOT NULL | CHECK in (`collection`, `category`, `product`, `page`, `url`). |
| `collection_id` | TEXT | FK `collections.id` ON DELETE RESTRICT. |
| `category_id` | TEXT | FK `categories.id` ON DELETE RESTRICT. |
| `product_id` | TEXT | FK `products.id` ON DELETE RESTRICT. |
| `page_key` | TEXT | CHECK in (`contact`, `delivery_policy`, `return_policy`, `track`) from `menuPageKeys`. |
| `url` | TEXT | CHECK starts with `/` (not `//`) or `https://`, length at most 300. |
| `is_visible` | INTEGER NOT NULL DEFAULT 1 | |
| `show_in_bottom_nav` | INTEGER NOT NULL DEFAULT 0 | The Offers slot. Partial unique index `uq_menu_items_bottom_nav ON (menu_id) WHERE show_in_bottom_nav = 1`. |
| `created_at`, `updated_at` | TEXT | |

Constraints: `menu_items_link_check` requires that exactly the column matching `link_type` is non-null and the others are null. Index `idx_menu_items_menu_parent_sort ON (menu_id, parent_id, sort_order)`. Triggers `menu_items_depth_insert` and `menu_items_depth_update` mirror the category triggers (depth at most 3, no cycle), and `menu_items_same_menu` aborts when `parent.menu_id <> NEW.menu_id`. RESTRICT on targets: a menu item must never silently lose its target; deleting a collection, category or product in use is refused with the list of menus.

## `collections` (new)

| Column | Type | Notes |
| --- | --- | --- |
| `id` | TEXT PK | UUID. |
| `slug` | TEXT NOT NULL UNIQUE | `slugRule`. |
| `title_bn` | TEXT NOT NULL | 1 to 80. |
| `title_en` | TEXT | Falls back to bn. |
| `description_bn`, `description_en` | TEXT | Intro text, at most 600. |
| `image_url` | TEXT | 3:1 banner (media URL). |
| `image_alt_bn`, `image_alt_en` | TEXT | The API requires `image_alt_bn` when `image_url` is set. |
| `kind` | TEXT NOT NULL | CHECK in (`manual`, `automated`). Immutable after create (trigger `collections_kind_immutable`). |
| `match_mode` | TEXT NOT NULL DEFAULT 'all' | CHECK in (`all`, `any`). Meaningful for `automated`. |
| `default_sort` | TEXT NOT NULL | CHECK in (`manual`, `best_selling`, `price_asc`, `price_desc`, `newest`, `shuffle`); CHECK `kind = 'manual' OR default_sort <> 'manual'`. |
| `starts_on`, `ends_on` | TEXT | Dhaka dates `YYYY-MM-DD`, inclusive. CHECK GLOB date shape and `ends_on >= starts_on`. |
| `status` | TEXT NOT NULL DEFAULT 'draft' | CHECK in (`draft`, `active`). |
| `created_at`, `updated_at` | TEXT | |

Visible means `status = 'active'` and today (Dhaka) is inside the window. "Seasonal" is a collection with a window; there is no extra flag.

## `collection_products` (new, manual collections)

| Column | Type | Notes |
| --- | --- | --- |
| `collection_id` | TEXT NOT NULL | FK `collections.id` ON DELETE CASCADE. |
| `product_id` | TEXT NOT NULL | FK `products.id` ON DELETE CASCADE. |
| `position` | INTEGER NOT NULL | CHECK `>= 0`. |

PK `(collection_id, product_id)`. Index `idx_collection_products_position ON (collection_id, position)` (not unique, so a reorder is one batch of updates with no temporary offsets; ties are broken by `product_id` for a total order). Trigger `collection_products_manual_only` aborts when the collection is `automated`.

## `collection_rules` (new, automated collections)

| Column | Type | Notes |
| --- | --- | --- |
| `id` | TEXT PK | UUID. |
| `collection_id` | TEXT NOT NULL | FK ON DELETE CASCADE. Index. |
| `field` | TEXT NOT NULL | CHECK in (`category`, `attribute_value`, `price_gte`, `price_lte`, `in_stock`, `on_discount`, `organic`, `new_within_days`). |
| `category_id` | TEXT | FK `categories.id` ON DELETE RESTRICT. For `category` (includes descendants). |
| `attribute_value_id` | TEXT | FK `attribute_values.id` ON DELETE RESTRICT. For `attribute_value` (brand and any other attribute). |
| `int_value` | INTEGER | Paisa for `price_*` (CHECK `>= 0`), days for `new_within_days` (CHECK 1 to 365). |

CHECK `collection_rules_shape`: `category` has only `category_id`; `attribute_value` only `attribute_value_id`; `price_*` and `new_within_days` only `int_value`; `in_stock`, `on_discount`, `organic` none. Rules of the same field combine with OR (two categories, two brands); across fields they combine by `match_mode` (`all` = AND, `any` = OR). Trigger `collection_rules_automated_only`.

Derived and never stored: automated membership, product counts, best-selling rank, shuffle order.

## `pages` (new)

| Column | Type | Notes |
| --- | --- | --- |
| `key` | TEXT PK | CHECK in (`home`) from `pageKeys`; widened by a later migration when more pages exist. Seeded with `home`. |
| `draft_json` | TEXT | Draft document, NULL when there is no unpublished change. CHECK `json_valid` and `length <= 262144`. |
| `draft_base_version` | INTEGER | The `version_no` the draft started from (stale-save check). CHECK `draft_json IS NULL OR draft_base_version IS NOT NULL`. |
| `updated_at` | TEXT NOT NULL | |

## `page_versions` (new)

| Column | Type | Notes |
| --- | --- | --- |
| `id` | TEXT PK | UUID. |
| `page_key` | TEXT NOT NULL | FK `pages.key` ON DELETE CASCADE. |
| `version_no` | INTEGER NOT NULL | Monotonic per page, `max + 1` in the publish batch. |
| `content_json` | TEXT NOT NULL | `{ schemaVersion: 1, sections: [...] }`. CHECK `json_valid`, size at most 262144. |
| `published_by` | TEXT | FK `user.id` ON DELETE SET NULL. |
| `published_at` | TEXT NOT NULL | Default now. |
| `note` | TEXT | Optional, at most 120 (rollback writes `Rollback to v<N>`). |

Unique `(page_key, version_no)`. The published document is the row with the largest `version_no`; there is no pointer column to drift (principle I). The publish batch inserts the new row, then deletes `version_no <= new_no - 10`, so at most 10 remain. Trigger `page_versions_immutable` aborts any UPDATE of `content_json`. Rollback inserts a new version copied from the chosen one.

### Section JSON (validated by Zod, stored inside the documents)

```
Section = { id: uuid, type, enabled: boolean, startsOn?: date, endsOn?: date, settings: <by type>, blocks?: Block[] }
Text    = { bn: string, en?: string }                       // en optional, falls back to bn
Image   = { url: string, alt: Text, width: int, height: int } // alt.bn required
Link    = { type: collection|category|product|page|url, ref: string }
```

| type | settings | blocks |
| --- | --- | --- |
| `hero_carousel` | `autoplay: false`, `intervalSec` 4 to 12 | 1 to 5 `slide`: `desktopImage?`, `mobileImage?`, `badge?`, `heading` (80), `subheading` (160), `cta?: {label: Text(24), link}`, `align` |
| `announcement` | `text: Text(140)`, `link?`, `dismissible: true`, `tone: brand\|offer` | none |
| `category_strip` | `title?: Text`, `source: auto\|manual`, `limit` 6 to 16 | manual: `category` blocks `{categoryId}` |
| `usp_bar` | none | 2 to 4 `usp`: `icon` (fixed icon list), `title: Text(40)`, `text?: Text(80)` |
| `product_rail` | `title: Text(60)`, `collectionId`, `limit` 4 to 12, `minProducts` 1 to 12, `seeAll: boolean` | none |
| `banner` | `columns` 1 to 3 | 1 to 3 `banner`: `image`, `link`, `heading?`, `cta?` |
| `category_grid` | `title?: Text`, `source`, `limit` 4 to 12 | as `category_strip` |
| `product_grid` | `title: Text(60)`, `collectionId`, `pageSize` 12, `loadMore: boolean` | none |
| `rich_text` | `body: Text` (limited markdown: paragraphs, bold, lists, links; sanitised at render), `align` | none |

Limits: 25 sections, 50 blocks per section, whole document 256 KB. `collectionId` and `categoryId` inside JSON are soft references (no FK possible). The admin delete of a collection or category checks the draft and the latest version and refuses with the list; the storefront skips a section whose reference no longer resolves. A guard test compares the registry type list with the Zod union.

## Migration of `storefront_homepage`

Version 1 is built from the single old row with `json_object` and `json_array`, after a guard insert that aborts (`CHECK (ok = 0)`) when row `id = 1` is missing:

1. `announcement` from `announcement_text` (only when non-empty, tone `brand`).
2. `hero_carousel` with one slide: `heading` from `hero_title`, `subheading` from `hero_subtitle`, `badge` from `hero_badge`. No image: the component renders a text-only slide on a brand tint when images are absent. Old text is bn (the only language it had), so `en` is omitted.
3. `usp_bar` with `free_delivery_text` (icon `truck`) plus fresh, genuine and easy returns defaults with bn and en text.
4. `category_strip` (auto, limit 12) and a `product_grid` bound to one automated collection `all-products` created by the migration (rule `in_stock`, default sort `shuffle`, status `active`).

A final guard compares counts (`page_versions` has exactly one row for `home`) before `DROP TABLE storefront_homepage`.

## Cache tags (not stored)

`home`, `menu:main`, `menu:footer`, `collection:<id>`, `category-tree`, `catalog` (all list and rail responses), `product:<id>`. See `plan.md`.

## Documentation obligations (principle I)

Add to `apps/api/src/database/README.md`: the table list, normal-form rows for `menus`, `menu_items`, `collections`, `collection_products`, `collection_rules`, `pages`, `page_versions`, `category_slug_history`, the three new category columns, the removal of `storefront_homepage`, and the "no stored depth" note. Deliberate redundancy added: none (the page document is a snapshot document, and its soft references are guarded as above). Audit queries: published page versions per page at most 10; menu items whose link column does not match `link_type` (impossible by CHECK, kept as a query); categories deeper than 3 (must return no rows).
