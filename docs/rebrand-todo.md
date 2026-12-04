# Rebrand: Bagdad -> Sosthir Bazar (স্বস্তির বাজার)

User-visible strings are done (app title, admin title, i18n brand, storefront fallback name, OTP SMS fallback, OpenAPI title).

Code-level renames still pending:

- Package scope `@bagdad/*` -> `@sosthirbazar/*` (all package.json, imports, turbo filters, CI `--filter @bagdad/api`).
- Local D1/wrangler names under `apps/api/.wrangler` (old `bagdad-db` local state).
- Comments mentioning Bagdad (e.g. `packages/ui/src/styles.css` header).
- Test fixtures using "Bagdad Fresh" (`apps/api/src/modules/admin/storefront/analytics.test.ts`).
- Seed/demo data and local accounts such as `owner@bagdad.local`.
- Repo folder name `bagdad` and any docs/specs references.
- Cookie/storage key prefixes (`bg_consent`, `__bg*`) if desired; renaming resets users' saved state.
