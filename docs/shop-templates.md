# Shop templates

How a shop's **template** works and how to add a new one. This is the
contract every template follows; `CLAUDE.md` ("Shop templates") has the
short version of the rules.

## What a template is

- A **template** decides the **layout and design** of the two public
  pages: the shop page (`/[slug]`) and the product page
  (`/[slug]/[productId]`).
- The **look** (colours, banner, event banners, sections, profile, Promo
  bar, slides, highlights) is the shop's content and settings.
- Every Shopvano **feature** works in every template, through shared blocks
  (see below):
  - banner and event banners, the Promo bar;
  - Offers (sale badges, sale price, countdown) and discount codes;
  - sections (New arrivals, Featured, Back in stock, categories, All products);
  - filters, product cards and their badges (New, Sale, Few left, Sold out, Thrift);
  - the product page, share buttons, and the WhatsApp order button.
- The template's job is how these look, not whether they exist.
- The template is part of the look: `StoredLook.template` (optional).
  - A missing value means `"classic"`, today's page.
  - It is saved as a draft and published like any other look change (`shopLooks.saveDraft` / `publish`).

## Where things live

| What | Where |
| --- | --- |
| Template ids and declarations (pure, server + client) | `convex/lib/templates/registry.ts` |
| Switching rule (`withTemplate`) and plan rule (`needsTemplatePlan`) | same file |
| Slides rules (validator, limits, `cleanSlides`, `slideHref`) | `convex/lib/looks/slides.ts` |
| Highlights rules | `convex/lib/looks/highlights.ts` |
| Spotlight rules (one product + title) | `convex/lib/looks/spotlight.ts` |
| Home card rules (`promoBanners`: tiles, banners, small cards) | `convex/lib/looks/promoBanners.ts` |
| Hero card rules (`cleanHeroCards`, complete, "Starts from") | `convex/lib/looks/heroCards.ts` |
| Offers as tiles (public) | `convex/lib/sales/offers.ts` (`offerTiles`, in `public.shopBySlug`) |
| What visitors see (plan fallback to Classic) | `shownLook` in `convex/lib/looks/clean.ts` |
| Resolving (template palette, slides, highlights) | `resolveLook` in `convex/lib/looks/resolve.ts` |
| The data a template gets (built once) | `src/features/shop-templates/page-model.ts`, `types.ts`, `product-types.ts` |
| Public pages per template (server) | `src/features/shop-templates/pages.tsx` |
| Client views per template (previews, card) | `src/features/shop-templates/views.tsx` |
| A template's code | `src/features/shop-templates/<id>/` |
| Shared skin (card, grid, headings, rows, filters) | `src/features/public/shop-skin.tsx` |
| Blocks templates share between them (home sections, contact rows, social icons, chat link) | `src/features/shop-templates/{page-rules,contact-list,social-icons,chat-link}.ts(x)` |
| Public previews (`/templates`) | `src/features/marketing/templates/`, `src/app/templates/` |
| Template picker, editor panels, onboarding step | `src/features/shop-templates/{picker,editor,onboarding}/` |
| English texts | `messages/en.json`: `ShopTemplates.*` (editor, picker, onboarding), `TemplateShop.*` (shop pages) |

## The declaration

Every template has one entry in `TEMPLATES` (`convex/lib/templates/registry.ts`):

| Field | Meaning |
| --- | --- |
| `profile` | `"avatar"`: the profile photo, with shape, border, size and decorations. `"logo"`: the shop image uncropped, no frame, sized by the template; the shop name when there's no image. |
| `hero` | `"banner"`: the look's banner. `"slider"`: up to `maxSlides` slides; with none, the look's banner shows. `"cards"`: three cards the seller fills (`heroCards`); until all three are filled, the look's banner shows. |
| `maxSlides` | At most `SLIDES_MAX` (3). Must be 0 unless the hero is `"slider"`. |
| `highlights` | The template has a trust strip under the hero. |
| `cardSummary` | Optional: the cards show the start of the description; `public.shopBySlug` sends it (`summary`) only then. |
| `colors` | `"full"`: accent and background. `"accent"`: accent only; the template keeps its own background. |
| `base` | The template's own palette and button style (accent, background, card, radius, button shape), used instead of the preset's. `null` means the preset's, as in Classic. |
| `layouts` | The product layouts the seller can pick. Empty means the template's own grid, and the layout option is hidden. |
| `editable` | The editor options it shows: `looks`, `colors`, `buttons`, `banner`, `slides`, `heroCards`, `highlights`, `profile`, `events`, `sections`, `spotlight`. "Template" and "Promo bar" always show. |
| `defaultSections` | The sections a seller starts from when switching to this template without arranging their own. The template's design is the default starting point. |
| `pages` | Menu pages beyond home and product: `shop`, `about`, `contact` (routes `/[slug]/<page>`). A template without one sends that address to the shop's home. With a Shop page, filter links go there (`catalogPath`). |
| `sectionIds` | Template-only sections it draws (`promoTiles`, `spotlight`): rows in the Sections tab, skipped by `buildShopSections`, drawn by the template through `ShopSections`' `blocks`. Other templates keep them saved, hidden (`withHiddenRows`). |

The editor reads the declaration:
- `sectionsFor(look)` in `editor/sections.tsx` shows only the declared options.
- Each panel follows its own fields:
  - Colours hide the background for `"accent"`.
  - Buttons show only the order wording when there is a `base`.
  - Sections hide the layout when `layouts` is empty.
  - Profile shows the logo guidance for `"logo"`.

## Design fidelity

- The reference template dictates what the shop page and product page look like: layout, spacing, typography, colours, image treatment, card style, hover and motion.
- Follow it closely. Don't restyle it to look like Classic.
- Differ only where Shopvano's data or features require it, and write those differences down (the PR and this doc's per-template notes).
- Rebuild with our components, Tailwind and the look tokens. Never paste the template's code, stylesheets, scripts, trackers or assets.
- Text colours come from the look tokens (`--foreground`, `--primary`, `--muted`…), so the contrast check covers the template. Every template's own design must pass `lookProblems` with zero warnings (tested in `registry.test.ts`).
- Product photos are whole (`object-contain` on a tinted tile), never cropped. Hero slide photos fill the slide around the seller's focal point; hero card photos are whole and keep their transparency (`keepTransparency`).
- No shadows on surfaces. Borders only; `shadow-float` only for floating menus.
- Lay a template out with container queries on its root: `@container/shop` and the `@3xl/shop:` … variants, not viewport `md:`. The same component then draws correctly on the page, in the phone preview and in the wide preview.

## Profile / logo

- The seller uploads one shop image (`shops.logoId`, Shop settings).
- `"avatar"` templates draw it with `ProfileAvatar`, with every profile option.
- `"logo"` templates draw it uncropped (for example `MetroShopMark`). On dark backgrounds it sits on a light chip.
- With no image, a template shows the shop name or initials in its own style.
- In a `"logo"` template the Profile tab shows `LogoGuidance`:
  - tips (transparent PNG, wide, at least 400 px);
  - a link to Shop settings.
- The profile options stay saved for templates that use them.

## Shared blocks (features are added once)

A template composes these, never re-implements them:

- **Data:** `buildShopModel` / `buildProductModel` (`page-model.ts`):
  - the "New" badges and the link's filters, limited to what the shop offers;
  - the running sale's summary, the event banner's sale link and the Promo bar countdown;
  - for templates with `usesCatalog`, the products on sale and the used categories.
- **Order:**
  - `ShopOrderProvider` gives live prices and stats.
  - The card buttons are `CardOrderButton` and `CardShareButton` (`product-card.tsx`).
  - The product page uses `OrderPanel`: sizes, colours, discount code, the WhatsApp message (`orderHref`) and share.
- **Catalogue:**
  - `ShopSections` draws the sections in the seller's order, the filters and the results grid.
  - It draws with the template's `ShopSkin` (`ShopSkinProvider`): the card component, grid classes, heading classes, which sections are a sideways row (`ProductRow`), and filters as a bar or a sidebar.
- **Other blocks:**
  - `PromoBar` and `ShopBanner` (normal and event banners);
  - `SalePrice` / `SaleCountdown`, `cardBadge`, `ConditionTag`;
  - `ProductGallery` + lightbox, `ShopInfoDetails`.

A new feature goes into the model or a shared block, so every template gets it.

## Scope

- Templates rebuild the shop's **home page and product page**, plus the pages their declaration lists in `pages` (only by the product owner's decision: Metro, Aura and Ember have Shop, About and Contact).
- Ignore everything else in the reference: About, Contact, Blog / Journal / News, FAQ, Testimonials, Newsletter, Instagram feeds, Lookbooks, Store locator, Login / account, Wishlist, Compare, Cart, Checkout, Payment, Search results pages, Policies, and any extra page.
  - Create no routes, menu items or data for them.
- Contact and About information comes from Shop settings ("About and contact"): no new fields, and no contact form (social media and contact details instead).
- Header and footer links to ignored pages are removed. Keep only what Shopvano supports: logo, shop name, WhatsApp, social links, share, categories, search.
- Shopvano is WhatsApp-first:
  - No cart, checkout or payment.
  - The main product button is always Order on WhatsApp.
  - Leave room in the header for a future order list, but don't build it.
- Never invent data: no ratings, reviews, brands, "in stock", shipping or warranty claims. A seller-written equivalent (like highlights) is fine.

## Fallbacks

- A template with a slider hero shows its items in one order: the live event banner, the seller's slides, then the shop's own banner when it has something to show (a photo, an artwork or text; a bare gradient isn't added). 2 or more slide together; one alone is still; none gives a plain band in the accent colour (Metro: `heroItems`; the covered banner is `ResolvedLook.coveredBanner`). Previews follow the editor's "Banner: Event / Normal" choice.
- A "sale" slide button or hero card opens all products while no sale runs.
- Hero cards are all or nothing: with fewer than three filled (a draft, a preview, a missing photo) the shop's own banner shows, never a demo card. A live event banner takes the large card's place. "Starts from" is the lowest price of what the large card opens (`startingPrice`), hidden when there is none.
- `shopLooks.publish` refuses a card-hero template until all three cards have a photo and a title (`HERO_CARDS_REQUIRED`). Onboarding saves it as a draft and says so.
- Empty sections are hidden (`buildShopSections`), and so are blocks without data:
  - highlights, category tiles (under two categories with a photo), the offer spotlight (no running sale), the featured spotlight (no featured product), footer columns with nothing filled.
- No placeholders for missing optional data.

## Public previews

`/templates` (linked in the marketing menu and footer, no login) lists every template; `/templates/<id>` and its pages show it on a sample shop.

- The previews draw the **real** template pages (`TEMPLATE_PAGES`) with the real models (`buildShopModel`, `buildProductModel`) in `demo` mode: no Convex read of a shop, no stats.
- `/demo` is the same machinery: the Aura template on the demo shop's products (`DEMO_SAMPLE`, slug `demo`, all Aura blocks filled), through `PreviewHome` / `PreviewMenuPage` / `PreviewProduct` with `DEMO_SOURCE` (`sampleShopPage` / `sampleProductPage` take any sample shop and slug). Only the demo layout adds the "This is a demo shop" bar.
- A sample shop's slug is `templates/<id>`, so every template link stays inside the preview. A template must build its links from `shop.slug` for this to work.
- Sample shops have no phone number and no social handle (they could belong to someone). Chat and order links open WhatsApp's contact picker (`shopChatLink`, `orderHref` with `demo`).
- Each card on `/templates` pictures the template's own home page on its sample shop (desktop layout, scaled to the card, drawn live: `TemplateCardPreview`), never a saved screenshot. Its Preview button opens a new tab.
- Preview pages are labelled "Preview", carry "Create your shop", are always in English and are kept out of search engines. `templates` is a reserved shop link.
- A new template appears in the list automatically; it needs a sample shop and a description (checklist).

## Switching and plans

- The picker's tiles show each template's home page on its sample shop (`TemplateCardPreview`), not the seller's.
- The switch preview and onboarding show the seller's shop, with **examples in the hero places not filled yet** (`withExampleHero`): hero cards titled "Your … card", one example slide for a slider. A note says so. They're never saved or shown to customers; the editor's main preview shows only what's real. Both link to the full preview (`/templates/<id>`, new tab).

- Switching template (`withTemplate`) deletes nothing. Without a review it changes the draft only.
  - Settings the new template doesn't use are kept but hidden, and come back on switch back.
  - Slide photos stay claimed: `lookImageIds` includes them.
- The editor shows a preview of the shop in the new template before confirming (`TemplatesSection`).
- **Plans:**
  - Classic is on every plan (`FREE_TEMPLATE`).
  - The other templates, with their slides and highlights, need the `allTemplates` plan feature (Pro and Business by default, editable on the admin Plans & features page).
  - The plan gates **choosing a different template**, not keeping the live one (`canUseTemplate` in the registry). `shopLooks.publish` refuses a switch to another non-Classic template without it (`PLAN_FEATURE_LOCKED`); `templateRequests.submit` does too. Drafts save on every plan.
  - A shop keeps the template it has published when its plan ends: visitors still see it, with its slides, highlights, spotlight, hero cards and promo banners (`shownLook` no longer reads the plan for it), and the seller can still edit and re-publish it. The downgrade dialog doesn't list it.
  - Leaving it (to Classic) is instant without the plan; going back to it, or to any other non-Classic template, needs the plan.
- Existing shops have no `template`, so they are Classic and see no change.
- Onboarding: after the shop is created, `/onboarding/template` offers the picker with a live preview.
  - Continue saves and publishes; a template the plan lacks is saved as a draft.
  - Skip keeps Classic.

## Review of switches

Switching the template of a live shop is a request a Shopvano admin approves (`convex/templateRequests.ts`, `convex/admin/templateRequests.ts`, `/admin/template-requests`).

- **Instant** (rule: `needsTemplateReview`):
  - a new shop until its first publish (`shops.firstTemplateOpen`, set by `shops.create`; shops from before have none);
  - while the admin setting "Review template switches" is off (`platformSettings.templateApproval`, on by default);
  - going to Classic without `allTemplates`: the shop is leaving a template it couldn't pick again, so there is nothing to review.
- **Request:** from the editor's switch preview. The shop is unchanged and shows "Pending review". One pending per shop, cancellable. Only the owner and Managers (`ownShop.manage`). Meanwhile `saveDraft` and `publish` keep the live template; other edits publish as usual.
- **Approve:** the published look and the draft switch at once. Refused for a shop you own or belong to unless you have `templateRequests.decideOwn` (super admins; logged with `ownShop`), for a suspended shop or a plan without the template.
- **Reject:** a reason is required and shown to the seller.
- **Revert:** the shop can go back for `TEMPLATE_REVERT_DAYS` (7) while the approved template is still live. Sections the switch added are removed unless the seller arranged them since. An admin "reset all" ends the window.
- **Template content** (slides, hero cards, highlights, spotlight) is filled after approval and isn't reviewed; the fallbacks show until then. A shop live without hero cards can still publish other changes.
- The owner and Managers get a notification, the owner an email; every step is in the shop's activity history and the admin audit log.

## Tech stack

- Next.js App Router, TypeScript strict, Tailwind v4 and our components only.
  - No raw HTML pages, external CSS or JS libraries, jQuery, Bootstrap or copied stylesheets.
  - No inline styles except design tokens and data (a seller's focal point, a colour swatch).
- Sliders and menus are small custom code (scroll-snap, `<details>`) or existing components.
- Motion only under `motion-safe:` or after checking `prefers-reduced-motion`.
- Autoplay pauses on hover / focus and has a pause button.
- Fonts come from `next/font/google` (open licence), `preload: false`, scoped to the template's root as CSS variables (Metro's `fonts.ts`). After adding a font, restart `next dev`: Turbopack only registers new `next/font` files at start.
- Images are the seller's own (Convex storage). The only exception is the sample shops of the public previews.

## Language

- Template pages and all template-related text are **English only for now**:
  - template names, descriptions, the picker, the editor options, the onboarding step and template page words.
- They live in `messages/en.json` under `ShopTemplates.*` and `TemplateShop.*`, listed in `ENGLISH_FIRST_NAMESPACES` (`src/i18n/fallback.ts`).
- `loadMessages("fr")` merges French over English, so French falls back to English for any key it lacks.
- To translate later, add the keys to `messages/fr.json`. The i18n test checks that French only adds known keys.
- Shared words that already exist in both languages (`Public.*`: badges, order labels, sizes…) keep coming from there, in the shop's language.

## Checklist: adding a template

1. Get the reference template's licence cleared. Never copy its files into the repo.
2. Audit it: every block, and for each, supported / new seller data / drop or adapt. List every difference from the design and every ignored page.
3. Add the id:
   - in `TEMPLATE_IDS` and `templateIdValidator`;
   - its declaration in `TEMPLATES`.
4. If it needs new seller data:
   - a new optional look facet (validator + `clean*` + `resolveLook` branch + tests);
   - keep it out of other templates (`shownLook` / `resolveLook` only show it for templates that declare it).
5. Create `src/features/shop-templates/<id>/`:
   - a shop view and a product view (client components taking `TemplateShopProps` / `TemplateProductProps`);
   - a card and a `ShopSkin`;
   - fonts if any (restart `next dev` after adding one).
   - Wrap the root in `ShopLookScope` with `@container/shop`.
6. Register it:
   - in `pages.tsx` (`Shop`, `Product`, `usesCatalog`);
   - in `views.tsx` (`Shop`, `Card`).
7. Add the English texts:
   - `ShopTemplates.names.<id>`, `ShopTemplates.descriptions.<id>`;
   - `TemplateShop.<id>.*`;
   - (the picker's tiles and `/templates` picture the template from its sample shop; nothing to draw).
8. Tests:
   - the declaration tests and the contrast test run for every id;
   - add tests for any new rule (pure) and Convex tests for anything stored.
9. Add its sample shop to `SAMPLE_SHOPS` (`marketing/templates/samples.ts`) and its description to `TemplatesPage.descriptions.<id>` (English and French).
10. Check by hand:
   - phone (360px) and desktop; 0, 1 and max slides; a live sale; a discount code; filters (bar and sidebar);
   - a sold-out product; a live event banner; a downgrade to Free (Classic shows) and back;
   - reduced motion, keyboard and focus.
11. Update this doc's notes and `CLAUDE.md` if a rule changes.

## Template notes

### Classic (`classic`)

- Today's page, the default for every shop.
- Profile avatar, the look's banner, every look option.
- Product cards and product page as in `CLAUDE.md` ("Public pages", "Shop looks").

### Metro (`metro`)

A duplicate of the **original** Orebi home page (the owner allowed its design, code and
UI assets; its name, logo, demo photos and demo text are never used). It was rebuilt in
our stack from its source (upstream commit `10dcd068`, read only) and its artwork's
measurements, and compared side by side with Playwright at 375 / 768 / 1280 / 1440px.

- **Tokens**:
  - ink = the look's accent (`--primary`, default `#262626`);
  - the original's fixed neutrals in `globals.css` (`--metro-soft` #F5F5F3, `--metro-soft-2` #F3F3F3, `--metro-grey` #767676, `--metro-light` #6D6D6D, `--metro-placeholder` #C4C4C4);
  - Poppins titles, DM Sans text, a 1440px column;
  - its breakpoints as container sizes (`@metro-md/shop:` = 667px …, carousel steps 481 / 770 / 1026px).
- **Header**:
  - Top bar (80px, sticky, white): logo + shop name, then Home / Shop / About / Contact (the current one bold and underlined). Under 667px: a menu button and the original's dark drawer.
  - Second bar (#F5F5F3, 96px from 960px): "Shop by Category" (ink menu → the Shop page filtered); the search bar with its live result list (tap to open, no results page); "Chat on WhatsApp" and Share.
- **Pages** (the original's "Home › Page" title block):
  - **Shop** (`/shop`): sidebar (category, colour, size, price, plus condition / for / sale / new when used; a "Filters" sheet on phones), grid or list view, Sort, Show 12 / 24 / 36 / 48, numbered pages, all in the link. Filters show whatever the product count unless the seller turned them off (`listingAccess`).
  - **About** (`/about`): name and description, opening hours, delivery areas, "Continue Shopping".
  - **Contact** (`/contact`): one column. A smaller title and the shop's description (no breadcrumb), then a soft-bordered list of rows with tinted icons: opening hours first, WhatsApp, the city on Google Maps (`mapLink`: there is no street address), delivery areas, social links (hours and delivery areas have nothing to open). Only what's filled; no form or picture.
  - The home page leaves "All products" to the Shop page, and shows it only when nothing else would (`homeSections`).
- **Hero** (`heroItems`): the live event banner, the slides and the shop's banner slide together in one 1920×597 frame; a banner alone is still; nothing gives a plain accent band. On banner items the counter sits on a light backing.
  - Slides are drawn like the original 1920×597 artwork: text at 15.4% left; "Up to X%" only when the button leads to the running sale; the photo on the right; the vertical 01/02/03 counter at 7%.
  - Autoplay every 3s only when motion is allowed, pausing on hover or focus, with a pause button.
- **Strip**: the seller's highlights (title only; the line is screen-reader text), spread `justify-between`, `shadow-sm` → `hover:shadow-md`.
- **Sections**, in the seller's order:
  - Promo tiles: live Offers first with "Up to X%" (`offerTiles`, the sale's name as the title, "Special offer" when empty), then categories without a percentage. 3 tiles = the original mosaic; 2 or 1 = wide tiles.
  - New Arrivals: the carousel, 4 / 3 / 2 / 1 per view, round arrows that wrap.
  - Featured: the original's "Our Bestsellers" grid, titled Featured.
  - Spotlight: the original "Product of the year" band. The seller picks the product (`spotlight` facet); the product's own description; opens the product.
  - Special Offers: the `sale` section.
  - Promo tiles and Spotlight are template-only section entries (`sectionIds`). Classic never shows or draws them, and they stay saved, hidden, while another template is used.
- **Card**:
  - a square tile with the photo filling it, the ink 92×35 badge (every Shopvano badge in that style);
  - the white panel sliding up on hover (0.7s), with Order on WhatsApp / View Details / Share;
  - name (Poppins text-lg bold) and price (#767676, 14px; sale price + crossed-out price), colours line;
  - touch screens: an Order + share row under the price.
- **Footer** (#F5F5F3): "More about {shop}" + description + round ink social icons, "Shop" categories, "Contact" (WhatsApp, city), copyright line.
- **Editor options**: Colours (accent), Buttons (order wording), Banner (fallback), Slides, Highlights, Spotlight, Profile (logo tips), Event banners, Sections.

**Recorded exceptions** (decided by the product owner):
- **Photos fill** the cards, promo tiles, spotlight and search rows (cropped to cover). The product page gallery and lightbox still show whole photos.
- **Template shadows**: the strip's `shadow-sm` / `hover:shadow-md` and the search list's `shadow-2xl`.

**Differences from the original**, for Shopvano's data, features and accessibility:
- **Removed**:
  - cart, account menu, wishlist and compare: replaced by Order on WhatsApp, Share and Chat on WhatsApp;
  - the Journal link and page, the contact form, "Shop by Brand" (Size takes its place), the "Best Sellers" sort, the newsletter, payment logos, "Your account" and the credit line.
- **Real data only**:
  - "Our Bestsellers" is Featured and "Product of the year" is the seller's Spotlight; no bestseller claims.
  - Promo tiles come from real Offers and categories.
- **Phones**: slide and tile text, buttons (44px) and heights stop shrinking at readable minimums. The original images shrank until unreadable.
- **Search** shows "No products match" instead of an empty box.
- **Extra on the page**:
  - a hidden page title (h1);
  - the Promo bar above the header;
  - a pause button on the slider.

### Aura (`aura`)

Rebuilt from an MIT-licensed Next.js template ("Copyright (c) 2025 GreatStackDev"); its
name, logo, demo text and branded product photos are never used. It was compared side by
side with the original running locally, at 375 and 1440px.

- **Tokens**:
  - the look's accent (`--primary`, default `#4f46e5`) on the WhatsApp pill and badges;
  - the original's fixed colours (green, orange and blue card tints, `--aura-tile`, `--aura-spec-1/2/3`);
  - Outfit, a `max-w-7xl` column, `rounded-3xl` hero cards.
- **Header**: shop mark (logo, else name), Home / Shop / About / Contact, search pill (from 1280px; opens `/shop?q=`), Share, WhatsApp pill. On phones a menu sheet.
- **Home**: Promo bar; the three hero cards; the category ribbon (hidden under two categories; a still, wrapped row with reduced motion); the seller's sections as "Latest Products" (4), "Featured" (8), "Special Offers" and "Back in Stock", each with "Showing X of Y products" and "View more"; "Our Specifications" (the highlights); footer.
- **Card**: a grey tile with the photo inset and whole, zooming on hover; name, price, colour dots; one badge; Order on WhatsApp + share over the tile on hover (mouse) or under the card (touch).
- **Shop** (`/shop`): "All Products" with the shop's own filter row.
- **Product**: breadcrumb, thumbnails beside the photo, price in dark slate, `OrderPanel`, Description / Shop info tabs, "Product by {shop}".
- **About** and **Contact** (the contact rows shared with Metro, `ContactList`).
- **Editor options**: Colours (accent), Buttons (order wording), Banner (shown until the cards are filled), Hero cards, Highlights, Profile (logo tips), Event banners, Sections.

**Differences from the original**:
- **Removed**: cart, login, newsletter, add to cart and quantity, star ratings and reviews, the "free shipping / secure payment" lines.
- **Replaced**: its offer bar by the Promo bar; "Best Selling" by Featured (Shopvano doesn't rank sales); its fixed specifications by the seller's highlights; Twitter and LinkedIn by Instagram, TikTok, Facebook and WhatsApp.
- **Added**, in its style (it had none): Offers and Back in stock sections, filters, About and Contact pages, card badges.
- **Readability**: the accent is one step darker than its indigo, and pale-on-pale texts are darkened to be read.

### Ember (`ember`)

Rebuilt from an MIT-licensed HTML template (its third home page, side-filter shop page,
product, about and contact pages). Its name, logo, demo text, photos and code are never
used. Compared with the original in headless Chrome at 375, 768, 1280 and 1440px.

- **Tokens**: the look's accent (`--primary`, default `#d33a00`, the original's
  `#ff4500` one step darker so white text passes contrast); the original's neutrals in
  `globals.css` (`--ember-soft`, `-faint`, `-line`, `-grey`, `-ink`); Open Sans; a
  1140px column; 30px gutters.
- **Header**: shop mark (logo, else name), round search with live results, WhatsApp and
  Share; then the square menu button (side sheet: pages and categories), the uppercase
  menu and the home icon. White over the slider when every item is a seller's slide;
  otherwise solid.
- **Home**, in the seller's order (the Shop page keeps "All products"):
  - Slider (`heroItems`): slides with tag, title, line, "Starting At" (the real lowest
    price of what the button opens) and button; upright bar dots; autoplay with a pause
    button, off with reduced motion. No items = a plain accent band.
  - `categoryTiles`: three tiles. Untouched, the biggest categories with a photo (hidden
    under two). The seller may set each tile's photo, title and link; what's left empty
    stays automatic, and automatic tiles skip categories already linked (`emberTiles`).
  - `banners`: the square banner beside two small cards and the wide banner. The small
    cards are the seller's (photo, title, link), else products (Featured, then newest).
    Hidden until one of the four has a photo (`emberCards`).
  - Home cards are the `promoBanners` facet, edited in the "Home cards" tab. Any number may
    open the same category; a "sale" link opens all products while no sale runs.
  - "Recent Products" (`newArrivals`), "Featured Products" (`featured`, category tabs and
    "Load More"), "Special Offers" (`sale`), "Back in Stock" (off by default), category
    sections as small cards (4).
  - `productColumns`: On Offer / Just In / Last Pieces; an empty column is hidden.
  - Black footer: contact and social, Shop pages, categories, About the shop, copyright.
- **Shop** (`/shop`): boxed, collapsible filters (category, price min / max, colour, size,
  and condition / for / sale / new when used; a "Filters" sheet on phones), results box
  with removable filters, Grid / List, Show, sort, round page numbers.
- **Product**: breadcrumb, gallery with thumbnails below, name, `OrderPanel` (labels and
  short text under the price, its `afterPrice` slot), Description / Shop info tabs,
  "You may also like" (same category, 4).
- **About**: one card, "Welcome to {shop}", description, hours and delivery, "Shop Now".
- **Contact**: boxes for WhatsApp, the city on Google Maps and opening hours, then
  delivery areas and social links. Only what's filled; no map frame or form.
- **Editor options**: Colours (accent), Buttons (order wording), Banner, Slides, Home cards,
  Profile (logo tips), Event banners, Sections. No highlights or spotlight.

**Photos**: product photos stay whole on a grey tile; slides, category tiles and the
banners are cropped to fill (the seller picks the focus point).

**Exceptions kept to match the original** (to be confirmed by the product owner):
the soft shadows on cards, filter boxes, the results box and the inner-page boxes.

**Differences from the original**:
- **Removed**: cart, quantity, wishlist, quick view, price-drop email, accounts, language
  and currency menus, ratings and reviews, tags, stock counts, product policy, shipping
  and manufacturer filters, best-selling and rating sorts, brand slider, team,
  testimonials, map, contact form, newsletter, payment icons, countdown to a fixed date.
- **Real data only**: "Best Selling" is Featured; "Special / Weekly / Flash" are
  On Offer / Just In / Last Pieces; the second category row is the seller's category
  sections.
- **Added**: Offers and Back in stock sections, card badges, the Promo bar, a dark shade
  behind the slide text, a pause button, a hidden page title.

### Volt (`volt`)

An electronics-store layout rebuilt from an HTML template (home, shop and contact pages
only; the download has no product or about page). Its name, logo, demo text, photos and
code are never used; nothing is copied, everything is redrawn in our stack. Compared with
the original in headless Chrome at 375, 768, 1280 and 1440px.

- **Licence (release blocker)**: the original is CC BY 4.0 and its terms ask to keep the
  author credit unless a credit-removal licence is bought. **Status: licence pending.**
  Volt is built with no credit; buy the credit-removal licence before it goes live.
- **Tokens**: the look's accent (`--primary`, default `#da7d00`, the original's `#f28b00`
  one step darker so chips and the logo border reach 3:1 on white; text on it is derived,
  ink); the original's neutrals in `globals.css` (`--volt-soft`, `-line`, `-grey`, `-ink`,
  `-hot`, `-mute`); Open Sans for text, Roboto for headings and the menu; a 1320px column
  with 12px gutters; photos 5:4 on cards, banners 3:2; breakpoints `@volt-md/lg/xl` on the
  shop container.
- **Header**: top bar (shop links, WhatsApp, Share), logo or name with a search that lists
  live results (with a category choice), then the accent menu bar with "All categories"
  (counts) and Home / Shop / About / Contact. A side sheet on phones.
- **Home**, in the seller's order: slider (`heroItems`, max 3 slides, autoplay with a pause
  button, off with reduced motion) with the **spotlight** product as the card beside it
  (else the biggest saving; none = the slider goes full width); highlights strip
  (max 4); `promoTiles` (live offers, then categories); `productTabs` ("Our Products":
  All / New Arrivals / Featured / On sale, empty tabs hidden, max 8 per tab); `banners`
  (two wide banners, the `bannerLeft` / `bannerRight` slots of `promoBanners`, the right one
  defaulting to the running sale; hidden until one has a photo); then the shared sections
  (New Arrivals carousel, Featured, Offers, Back in stock off by default, categories, All).
- **Shop** (`/shop`): title band, side column (categories with counts, price, colour,
  size and condition / for / offer when used, a featured list, a sale banner), search,
  sort, Grid / List, Show, page numbers.
- **Product** (derived from the preview picture and the stylesheet, so close, not exact):
  title band, side column, whole-photo gallery, `OrderPanel` (stock labels and a short
  description in `afterPrice`), Description / Shop info tabs, related products (same
  category, 4); a fixed order bar on phones.
- **About / Contact**: the original's contact-page style: About card with description,
  hours, delivery and "Shop Now"; Contact boxes for WhatsApp, the city on Google Maps, hours,
  delivery and socials. Only what's filled; no form, no map frame.
- **Editor options**: Colours (accent), Buttons, Banner, Slides, Highlights, Spotlight (the
  card beside the slider), Home cards (two banners), Profile (logo tips), Event banners,
  Sections. Pro / Business (`allTemplates`), English only.

**Fashion-only fields on an electronics shop**: all three are optional and unchanged.
*Size* is free text ("128 GB"): the choice and filter show only when filled, labelled
"Size". *For* (audience) shows nothing and has no filter when empty (it stays under "More
details" in the product form). *Condition*: only Thrift gets a badge, which reads oddly
for refurbished devices. Colour works as is. There is no specs or warranty field: sellers
write them in the description. Categories `phones`, `computers`, `audio`, `cameras` and
`tv` were added for every shop, with home, beauty, jewelry, furniture, appliances,
kids, sports, food and books after them. The category list is shared by every template
(`CATEGORY_KEYS`); a new key needs no template code.

**Differences from the original**: no sticky menu, no back-to-top button, no photo in the
title band (a plain ink band); the product gallery is the shared one (small square
thumbnails). **Removed**: cart, checkout, quantity, wishlist, compare, accounts, currency
and language menus, newsletter, ratings, reviews, comment form, contact form, map frame,
"Top Selling" (replaced by On sale), popularity and rating sorts, tags, the
additional-products list, shipping / returns / payment claims, loading spinner.

## Availability to sellers

Admins (`/admin/templates`, super admins) can switch a template off for sellers. It then disappears from the seller picker (onboarding, Shop look) and is refused on the server (`TEMPLATE_UNAVAILABLE`), but it stays on the public Templates page, the landing page and the demo, shops already using it keep it, pending requests can still be decided, and support mode can still assign it. Classic is always available; the last enabled template can't be switched off. Rules: `convex/lib/templates/availability.ts`.
