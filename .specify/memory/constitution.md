# Sosthirbazar Constitution

Sosthirbazar is a grocery store for Bangladesh: a Hono + Drizzle API on Cloudflare D1 (`apps/api`), a TanStack Start
admin (`apps/web`) and a Next.js storefront (`apps/storefront`), sharing `@sosthirbazar/ui`, `@sosthirbazar/i18n` and
`@sosthirbazar/contracts`. These rules are derived from `apps/api/src/database/README.md`, the schema in
`apps/api/src/database/schema/` and the patterns already in the code. Every spec, plan and task list MUST
pass them.

## Core Principles

### I. Normalised data, documented redundancy (NON-NEGOTIABLE)
The schema is third normal form. A value that can be computed is not stored (order subtotal, total, payment
status and method, discount usage are derived in `lib/payments.ts` and `lib/discounts.ts`). A stored copy is
allowed only when it is listed in "Deliberate redundancy" in `database/README.md` with its reason, its
enforcement (CHECK, trigger, composite foreign key or same-batch write) and an audit query that returns no
rows. Order, order-item and address snapshots (`customer_name`, `product_name`, `unit_label`, `unit_price`,
`shipping_address_snapshot`, and any variant title) are facts of the sale, not redundancy: they are written
once at placement and never rewritten. A new feature that adds a table or column MUST add its row to the
normal-form analysis in the README in the same change.

### II. Money is integer paisa
Money is `INTEGER` paisa in the database, sums are done in paisa, and the HTTP API speaks taka. Conversion
happens only at the API boundary with `lib/money.ts` (`toPaisa`, `fromPaisa`). One currency (BDT); no
`currency` column. Money columns have `CHECK (>= 0)` unless a signed value is the point.

### III. Time is ISO UTC, reporting is Dhaka
Timestamps are ISO 8601 UTC with milliseconds and `Z`, from the column default or `nowIso()`. Calendar-day
facts (discount `starts_at` / `ends_at`, daily reports, "today") are Dhaka dates (UTC+6, no DST) computed
with `lib/time.ts`. Never store local time; never group by UTC day for a report.

### IV. D1 batch is the transaction; the database enforces invariants
Multi-row writes go through one `db.batch([...])`, which is one transaction. Invariants live in the database
first (`CHECK`, `UNIQUE`, partial unique indexes, foreign keys with explicit `RESTRICT` or `CASCADE`,
triggers) and in the API second. Enumerations are `TEXT` with `CHECK (col IN (...))` built from the same
`as const` array the TypeScript type uses. After a failed batch the API diagnoses the cause from the data,
not from error text, and maps it to 400, 403, 404 or 409. Stock changes always write the ledger row in the
same batch.

### V. One list contract
Every list endpoint takes `?page&pageSize&sort&q&<facet>` (`lib/list.ts`, `@sosthirbazar/contracts/list-query`) and
returns `{ rows, total, all, facets }`. `pageSize` is one of 10, 20, 50, 100. Sort ids are whitelisted;
facets are comma separated; filtering, sorting, paging and counting happen on the server. No client-side
paging of a server list.

### VI. Permissions have a single source
`apps/api/src/auth/permissions.ts` (Better Auth admin plugin access control) is the only place that says who
may do what. A new admin resource adds a statement there, grants it to `owner` and `staff` explicitly, and
adds its path segment to `requiredFor`. The web app uses `usePermission("resource.action")` from
`@sosthirbazar/ui/permissions`, which reads the same statements. No role string checks elsewhere.

### VII. Bangla first, English second
Every user-visible string exists in both `bn` and `en` in `packages/i18n/src/messages`; Bangla is the default
locale. No literal UI text in components, including toasts, empty states, aria labels, validation messages,
printed documents and emails. Customer-facing content that an admin authors (payment instructions, option
names, unit names) is stored with a bn and an en value. Numbers, money and dates are formatted per locale.
The storefront follows the same rule.

### VIII. `@sosthirbazar/ui` only
Admin UI is built from `@sosthirbazar/ui` components and tokens (form, table, overlays, layout, elements). No ad hoc
styling libraries, no one-off copies of a component that exists. A missing component is added to
`packages/ui` first, with a test, then used. Pixel perfection is a requirement: misalignment, overflow,
unreadable Bangla text or a broken dark mode found while working is fixed in the same change.

### IX. Shopify-like admin behaviour
Follow established Shopify admin patterns for behaviour: a list page with a saved-view style filter bar,
bulk actions, a detail page with a card per concern and a sticky unsaved-changes bar, inline variant editing,
an Inventory page for adjustments, a Settings area for configuration. Behaviour only; no Shopify names,
logos or colours.

### X. Verified end to end before done
A feature is done only after it was driven through the real UI against a local API and D1 as an end user
would (admin and storefront, Bangla and English, desktop and mobile width), with screenshots checked. A bug is
first reproduced in that same end-to-end setting, then fixed, then re-verified. Unit and contract tests
cover rules (money, stock, normalisation, permissions); they do not replace the end-to-end pass. Lint errors,
type errors, failing or flaky tests found on the way are fixed even if unrelated.

### XI. Migrations are generated, reviewed, immutable
Change `schema/*.ts`, run `drizzle-kit generate --name <what_changed>`, then review the SQL by hand. An
applied migration or snapshot is never edited; only new ones are added. A rebuild of a table with children
uses the copy-to-backup pattern from `20261202180812_integrity_overhaul.sql` (`PRAGMA defer_foreign_keys`,
`_b_*` copies, children dropped first) because `DROP TABLE` fires `ON DELETE CASCADE` on D1. Data migrations
carry guard inserts into a `CHECK (ok = 0)` table that abort when an assumption breaks, and are tested on a
copy of real data. `drizzle-kit generate` must report no schema changes and `drizzle-kit check` must pass
afterwards. Remote rollout follows the README runbook (back up, staging first, verify, deploy API after
migration).

### XII. Secrets and public endpoints
Secrets are Worker secrets, never columns or source. Public endpoints validate input with Zod, cap sizes,
and never reveal other customers' data; admin endpoints sit behind the `/admin` guard.

### XIII. Plain text style
No em dashes anywhere (code, copy, specs, commits); use a plain dash. Generated files (`CHANGELOG.md`,
migration snapshots) are never hand edited. Commit messages carry no agent co-author unless the harness
adds it.

## Delivery Workflow

Spec Kit flow: specify, clarify, plan, tasks, implement. Specs state behaviour and are free of framework
detail; plans name files, migrations and endpoints. A plan must pass the Constitution Check against
principles I to XIII before research and again after design. Business rules that are not decided are marked
`[NEEDS CLARIFICATION]` (at most 3 per spec) rather than guessed.

## Governance

This constitution outranks other practice documents. Amendments are made by editing this file with a
version bump and a note on what changed and why; the database README and this file must not contradict each
other. Complexity that violates a principle is recorded in the plan's Complexity Tracking table with the
simpler alternative that was rejected.

**Version**: 1.0.0 | **Ratified**: 2026-12-03 | **Last Amended**: 2026-12-03
