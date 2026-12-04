# Message catalogs

One JSON tree per locale (`en`, `bn`) with identical file names and key paths.
`src/messages/en.ts` and `bn.ts` assemble them; types derive from the `en` JSON.

- `app.json`: app, home, locale, theme, showcase, notFound and error texts.
- `admin/<group>.json`, `storefront/<group>.json`: one file per top-level group (kebab-case of the key).
- `admin/brand.json` is a bare JSON string.
- `{name}` style values in the storefront (variants, filters, cart notice) are filled by the storefront with a plain replace. The shop does not use ICU plurals.
