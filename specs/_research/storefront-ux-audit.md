# Storefront UX audit (2026-12-03, ui-ux-designer agent)

A read-only audit. The agent read `components/Header.tsx`, `HeroBanner.tsx`, `StorefrontClient.tsx`, `ProductCard.tsx`, `app/layout.tsx` and `app/globals.css` in full. It did not open `ProductDetailClient.tsx`, `CartDrawer.tsx` or `app/page.tsx`.

## Problems found

### Header
- **Location chip** (Header:51-54): remove it, along with the `IconMapPin` import and the `shell.zone` string.
- **Announcement bar** sits inside the sticky header and costs about 28px. Make it non-sticky and dismissible.
- **Layout:** one row that relies on `flex-wrap` and order tricks, with no nav. Admin nav items and a mega menu have nowhere to go.
- **Search** state lives in `StorefrontClient`, so it only filters products already loaded on the homepage. It needs a global `/search?q=` route backed by a server query.
- **Logo** has no width or height, which causes layout shift.
- **Cart button** is slate-900 instead of the brand green, and its badge fails AA contrast.
- **Empty cart** still shows a "0" pill.
- **Account link** is about 40px tall, below the 44px touch target.

### Homepage
- The hero is hard-coded: no image, no admin banner, emoji used as icons, and a 2x2 grid of selling points. It pushes products below the fold on mobile.
- `StorefrontClient` is one large component, so the page cannot be built from sections.
- No shelves for featured, seasonal or deals products.
- The mobile cart bar ignores the safe-area inset and will collide with a bottom nav.
- Footer:
  - the year is hard-coded;
  - footer categories are plain text, not links, and only 4 are shown.

### Category browsing
- Categories are a flat pill strip with no hierarchy and no counts.
- The selected category lives in local state, so it has no URL, no SEO and no back-button support.
- Category matching uses exact slug equality, so selecting a parent category shows nothing.
- Filters are split:
  - attribute facets go to the server;
  - category, search, deals and sort are filtered on the client over the loaded array.
- No pagination and no loading skeletons.
- The sort control is 28px tall.
- No mobile filter drawer.

### Product card
- Images have a fixed height, no aspect ratio, no lazy loading and no srcset, and `object-cover` crops product packshots.
- Text is 11-12px, too small for Bengali.
- The description line is noise.
- The unit is shown twice.
- Buttons and steppers are 32px, below the 44px target.
- Out-of-stock items are not dimmed.
- No reduced-motion handling.
- The button position shifts with the title length.

### Foundations
- Fonts load through a render-blocking Google Fonts link. Self-host them and subset to bengali and latin.
- The emerald token ramp is remapped inconsistently.
- No `prefers-reduced-motion` handling.
- `focus:outline-none` is used, with no `:focus-visible` system.

## Information architecture

### Routes
- `/` (built from sections)
- `/c/[...path]`
- `/collections/[slug]`
- `/search?q=`
- `/product/[slug]`

### Navigation
- **Primary nav:** "Shop all" (opens the mega menu) plus 3 to 5 admin-managed items. Each item can link to a collection, category, page or URL, and has a bilingual label, an optional badge and a visibility flag.
- **Mega menu:** 2 levels (an L1 rail and L2 columns). The L3 level appears only on category pages. Children are lazy-loaded for each L1, and the tree API returns counts, `sortOrder`, `imageUrl` and `isMenuVisible`.

### Collection types
- **Featured:** manual order.
- **Seasonal:** a date window, and hides itself outside it.
- **Shuffle:** a seeded order per day.

## Wireframes

### Desktop header
```
| announcement (dismissible, not sticky)                                    [x] |
| [LOGO] [Shop all v] nav1 nav2 nav3 nav4   [বাং|EN] (user) [Cart ৳৪২০ 3]   |
| [ Q  পণ্য, ব্র্যান্ড বা ক্যাটাগরি খুঁজুন...                            ] |
Mega menu: L1 rail | L2 columns with "সব দেখুন (n)" | promo or collection card.
Opens on 150ms hover intent and on click or Enter; Esc closes it. Keyboard operable.
```

### Mobile header and bottom nav
```
| [=] [LOGO]                    [Q] [Cart] |  56px sticky, hides when scrolling down
| [ Q পণ্য খুঁজুন ]                         |
| ...                                       |
| [Cart bar] only when the cart is non-empty, above the nav |
| Home  Categories  Offers  Cart  Account   |  64px + safe-area inset
Drawer order: admin nav items, categories accordion (L1, L2, L3 drill-down with back), language, account.
```

### Homepage sections
| Section type | Notes |
|---|---|
| `hero_carousel` | 16:6 desktop, 4:3 mobile, 1 to 5 slides, no autoplay by default |
| `category_strip` | |
| `usp_bar` | |
| `product_rail` | Deals and seasonal; scroll-snap, 2.3 cards visible on mobile, 5-6 on desktop |
| `banner` | 1 to 3 columns |
| `category_grid` | |
| `product_grid` | Shuffle collection, 12 items, "load more" |
| `rich_text` | |

The storefront maps each section type to a component through a registry, and unknown types render nothing. Sections render server-side with skeletons, and the first image is prioritised for LCP.

### Category page
- Breadcrumb, title with product count, and a short description.
- L3 chips.
- Filter sidebar (price, brand, organic, availability) with active filter chips.
- Sort control.
- 24 products per page and a "load more" button.
- The URL is the source of truth for all of this state.
- The product query includes descendant categories (via a closure table or materialised path).
- On mobile, filters open in a bottom sheet.

### Collection page
- An optional 3:1 banner, intro text, and a seasonal tag with the date range.
- The same grid, filters and sort as the category page.
- Related collections.
- An expired collection redirects or returns 404.

## Visual guidance

### Fonts and type
- **Families:** Hind Siliguri for the UI, Noto Sans Bengali as fallback, both self-hosted.
- **Line height:** 1.6 for body text, 1.35 for headings.
- **Size:** 16px base, never below 14px for body text.
- **Scale** (desktop / mobile, weight):

| Role | Size | Weight |
|---|---|---|
| H1 | 32 / 26 | 700 |
| H2 | 24 / 20 | 700 |
| Card title | 16 / 15 | 600 |
| Price | 18 / 17 | 700 |
| Meta | 14 / 13 | 500 |

- No letter-spacing on Bengali text.
- Set the `lang` attribute to match the active language.

### Spacing
- 4px base on an 8px rhythm.
- Gutters: 16px on mobile, 24px on desktop.
- Max content width: 1280px.
- Gaps between sections: 32px on mobile, 48px on desktop.
- Touch targets at least 44px.

### Product grid and cards
- **Columns:** 2 on mobile, 3 on tablet, 5 on desktop, 6 on wide screens.
- **Image:** square, `object-contain` on white, lazy-loaded with `sizes`.
- **Card order:** image, name (2 lines), unit, price row, then a 44px button.
- The stepper replaces the button in the same footprint.
- **Badges:** one discount badge only; organic shown as a small leaf icon.
- **Out of stock:** image at 50% opacity, with a Notify or disabled button.
- **Hover:** desktop only, and off under reduced motion.

### Colour
- `#228b3e` on white has a contrast of about 4.35:1, which fails AA for small text.
- Primary buttons: `#116a28` (hover `#0d5620`) with white text.
- Green text: `#116a28` or darker.
- Use `#228b3e` only for large fills, icons and the logo.
- Background `#f8faf9`, cards white, borders slate-200, tinted areas emerald-50.
- Orange is only for offers: amber-600 as a fill, `#c2410c` as text.
- Drop sky, rose and lime from the UI.
- Cart button: green, with the badge white on `#0d5620`.
- **Tokens:** `--brand`, `--brand-strong`, `--accent`, `--surface`, and a standard emerald ramp.
- **Focus:** a 2px `#116a28` ring with a 2px offset.
- Never rely on colour alone to show state.

## Avoid
- Keeping the location element anywhere.
- Putting the whole category tree in the menu.
- Client-side filtering.
- Hover-only menus.
- A hamburger menu on desktop.
- More than 5 bottom nav items.
- Auto-advancing carousels.
- Emoji used as icons.
- Showing both the cart bar and a cart badge in the bottom nav.
- Triple sticky headers on mobile.
- Text under 12px, or touch targets under 44px.
- `object-cover` on packshots.
- An unseeded shuffle.
- Letting admin-entered data break the layout:
  - cap label lengths and clamp titles;
  - hide empty sections;
  - require bilingual fields with a fallback, and alt text.
- Autoplay or parallax without a reduced-motion fallback.
- Render-blocking font CSS.

## Suggested build order
1. Header and admin nav.
2. Tokens and fonts.
3. Product card and grid.
4. Category and collection routes with server-side filters.
5. Section registry.
6. Mobile drawer and bottom nav.
