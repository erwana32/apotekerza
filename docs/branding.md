# Branding

The company logo of **Apotek Erza**: where it comes from, how to use it, and the brand colours. The source files live in `source/` and are the **only** source of the logo. Layout, screen patterns, components, and accessibility rules are in `docs/design-system.md`; this document holds the logo, colours, and tokens.

## Source files

| File | Format | Use |
|---|---|---|
| `source/logo.svg` | Vector, `viewBox="0 0 1254 1254"`, transparent background, 3 gradients | **Preferred** everywhere: app header, login page, favicon source, printed documents |
| `source/logo-mark.png` | Raster 1254 × 1254, RGBA, **transparent background** | Raster use on any background (dark, coloured, photos), app icons, share images |

The mark: a mortar and pestle held by two hands, three capsules above, and a green "Rx" inside the bowl. The mark has no wordmark; the name "Apotek Erza" is set as text next to it.

## Rules

1. **`source/` is the single source.** Never redraw, recolour, crop, trace, or re-export the logo. Do not create another copy as a second source of truth.
2. **Consume by copy at build time.** Application code uses copies placed in `apps/web/public/brand/` (and `deploy/` if needed) produced from `source/` by a build step. Copies are generated, not edited, and are listed in `.gitignore` if the build produces them. The step is `apps/web/scripts/copy-brand.mjs`, run by `predev` and `prebuild`; it copies the two files verbatim. `deploy/Dockerfile.web` copies only those two files, and `.dockerignore` keeps the rest of `source/` out of the build context (`source/*` plus `!source/logo.svg`, `!source/logo-mark.png`).
3. **Prefer the SVG.** Use `logo-mark.png` only where a raster is required. Both files have a transparent background, so check legibility on dark backgrounds before using them there.
4. **Keep proportions** (square mark). Leave clear space around it of at least one capsule height. Do not stretch or add effects.
5. **Derived assets** (favicon, PWA icons, receipt logo) are derived from `source/logo.svg`. **The browser favicon** (added 2026-12-03) is the generated copy itself: `apps/web/index.html` links `/brand/logo.svg` (preferred) and `/brand/logo-mark.png` (for browsers without SVG icons), and the tab title defaults to "Apotek Erza". No separate favicon file exists, so there is nothing to keep in step with `source/`. An iOS home-screen icon (`apple-touch-icon`) is not set: iOS fills a transparent icon with black, so it needs a derived 180 px version on a white background, by a documented step (open). A receipt printed on a thermal printer needs a monochrome version: derive it from the SVG by a documented step and never by hand-editing.
6. The name text uses the application font, not a logo-style font. "Apotek Erza" is Indonesian user-facing text, so it is not translated.

## Brand colours (taken from `source/logo.svg`)

| Role | Start | End | Where in the mark |
|---|---|---|---|
| Blue (primary) | `#08B8F2` | `#0878F4` | Mortar, pestle, hands |
| Pink (accent) | `#FF168C` | `#E90083` | Capsules |
| Green (accent) | `#65E900` | `#19B900` | "Rx" |

Use these as design tokens in the Tailwind theme (`brand.blue`, `brand.pink`, `brand.green`), with the flat colour being the gradient start (to be confirmed with the designer).

**Accessibility note (contrast against white, computed):** `#08B8F2` 2.3:1, `#0878F4` 4.2:1, `#FF168C` 3.7:1, `#E90083` 4.4:1, `#65E900` 1.6:1, `#19B900` 2.6:1. WCAG AA for normal text needs 4.5:1, so none of the brand colours is safe for small text on white as is, and white text on `#08B8F2` or `#65E900` fails.

### Chosen tokens (decided 2026-11-30, app shell)

The flat brand token is the gradient start. Each brand colour also has a `-dark` variant used wherever it carries text or a button label. Tailwind v4 has no nested namespaces, so `brand.blue` is the utility `brand-blue` (`bg-brand-blue`, `text-brand-blue-dark`) defined in `apps/web/src/index.css` as `--color-brand-*`.

| Token | Hex | Contrast vs white | Use |
|---|---|---|---|
| `brand.blue` | `#08B8F2` | 2.30:1 | Accent only: icons, borders, charts. Never text. |
| `brand.blue-dark` | `#0669D4` | **5.28:1** | Links, primary buttons (white label), focus ring. |
| `brand.pink` | `#FF168C` | 3.66:1 | Accent only. |
| `brand.pink-dark` | `#CC0073` | **5.50:1** | Text on a light background. |
| `brand.green` | `#65E900` | 1.59:1 | Accent only. |
| `brand.green-dark` | `#0F7A00` | **5.52:1** | Success text, the active tab underline, the "on" track of a switch. |

`brand.blue-dark` is the one colour allowed on a primary button and on a link, and white on it is 5.28:1, so both directions pass AA. The neutral text token is `--color-ink` `#0F172A` (17.9:1).

### Interface tokens (decided 2026-12-01, from the review prototype)

Added on top of the tokens above, all contrast values computed. They are the look of the app as built: the shell, the shared UI blocks, Inter with its scales, the Dashboard blocks, and every screen follow them (migrated on 2026-12-02, Prompt 1.6). **This section was brought in line with the built design on 2026-12-03** (the developer asked for the rules to match the design as it is now): where it differs from the review prototype, this document and `apps/web/src/index.css` win.

| Token | Hex | Contrast | Use |
|---|---|---|---|
| `brand.pink-soft` | `#F19BDA` | `ink` on it 8.88:1 | **Defined, not used by the app today.** It was planned as the stronger hover; the built design uses `brand.pink-tint` for every hover (decided by the developer on 2026-12-03). Kept for a stronger hover where a touch screen may need it (POS). Text on it would be `ink` |
| `brand.green-soft` | `#A6E37A` | `ink` on it 11.81:1 | **Selected** state (stronger): the selected segment of a row of choices (the product type), and later the current step and the confirm buttons (Bayar). Text on it is `ink`. The active tab underline and the "on" switch use `brand.green-dark` (the underline and the knob track need the darker colour to be seen); the sidebar selected item is blue (rule 3) |
| `brand.blue-tint` | `#EAF4FF` | `brand.blue-dark` on it 4.75:1 | Soft blue fills: info alerts, icon chips, badges, the initial in the account menu, the **sidebar selected item** |
| `brand.pink-tint` | `#FFF0F8` | `brand.pink-dark` on it 5.00:1; `ink` 16.21:1 | Soft pink fills: "turun" chips and **every hover**: sidebar items and headings, tabs, ghost buttons, list options, the crumbs, the account menu, the chips and rows of the filter and table settings dialogs |
| `brand.green-tint` | `#F1FBE8` | `brand.green-dark` on it 5.18:1; `ink` 16.75:1 | Soft green fills: "naik" chips, success badges, success messages |
| `chart.green` | `#86D558` | 1.80:1 | Chart bars and fills only, never text. Softer than the neon `brand.green` over large areas |
| `line-control` | `#7B8AA0` | 3.51:1 on `surface`, 3.30:1 on `surface-muted` | The border of a control: input, select, textarea, the row of choices (WCAG 1.4.11). `line` and `line-strong` stay for card borders and dividers, which are decorative (added 2026-12-03, UI polish) |
| `brand.blue-deep` / `brand.blue-night` | `#054FA0` / `#043D7C` | white on them 7.98:1 / 10.69:1 | Primary button hover and pressed. The old hover mixed `blue-dark` with white and fell to 4.43:1 |
| `danger-deep` | `#8F1D17` | white on it above 8:1 | `danger` button hover and pressed |
| `disabled-bg` / `disabled-text` | `#EEF1F6` / `#7D889B` | not required (WCAG exempts inactive controls) | A disabled button: readable but clearly not available. Replaces `opacity-50` |
| `scrim` | `ink` at 40 % | n/a | The dim layer behind a dialog and the mobile menu |
| `shadow-sm` / `shadow-md` / `shadow-lg` | `0 1px 2px`, `0 8px 24px -8px`, `0 16px 40px -12px` of `ink` at 6 / 18 / 28 % | n/a | A card; a menu or popover; a dialog |

Rules:

1. **Neutrals stay as chosen on 2026-11-30:** `ink` `#0F172A`, `ink-muted` `#55617A` (5.84:1 on `surface-muted`), `line` `#DFE5EE`, `line-strong` `#C3CDDC`, `surface-muted` `#F6F8FB`. The lighter muted text tried in the prototype (`#5F7896`) fails 4.5:1 on tinted backgrounds and is not used.
2. **Three colours, three jobs (as built).** Blue = action (primary button, link, focus) and, in the sidebar, the selected item, so the selected item and the call to action read as one family. Pink = hover, always the soft tint (`brand.pink-tint`). Green = on, selected, or confirmed in forms: the active tab underline, a switch that is on, the selected segment, success messages and badges. Red (`danger`) stays only for errors and destructive actions. State is never conveyed by colour alone: the selected menu item is also bold with a bar and carries `aria-current="page"`, the selected tab is bold, a switch shows its knob position, and an error has an icon. One exception to the colour jobs, by the developer's choice on 2026-12-30: the prescription warning on products ("Obat ini memerlukan resep") is `brand.pink-dark`, always with its triangle icon and words (or accessible name), so it never depends on colour alone.
3. **App shell sidebar (revised 2026-12-02, on the developer's request to judge it as an ERP design):** a **light** sidebar (`surface`, a 1 px `line` border on its inner edge), whose accents are the blue of the primary buttons and the pink hover, not the company colours as a frame. The first version, a full `brand.blue-dark` frame with white text and a white panel for the open group, was dropped after review: a large saturated blue block tires the eye over a working day, it has the same blue as the primary buttons so the call to action stops standing out, pink hover and green selection both vibrate against it, and the logo needed a white circle to be readable on it. The new sidebar: **no coloured line along the top edge** (a blue-pink-green gradient of the three company colours was used first, then one solid `brand.pink-soft` line, and the developer removed it on 2026-12-02; the only brand colour in the frame is the logo and the blue of the selected item); the logo shown as it is, never recoloured and in no circle; group headings (the main menu) in small `ink-muted` capitals with the group icon on the left and a chevron on the right; the screens inside a group have **no icon** (decided by the developer on 2026-12-03), only `ink` text indented under the heading label; **hover** `brand.pink-tint` (`ink` on it 16.21:1; `ink-muted` on it 5.65:1); **selected** item on `brand.blue-tint`, bold, with its 4 px bar, its icon, and its label all in `brand.blue-dark`, the colour of the primary buttons, so the selected item and the call to action read as one family (decided by the developer on 2026-12-02; `blue-dark` on `blue-tint` is 4.75:1, AA for text and above 3:1 for the icon and the bar; the bar is also a shape cue, so state is never colour alone); the sidebar has **no user area**: the signed-in user's initial is a `brand.blue-tint` chip (`brand.blue-dark` on it 4.75:1) in the account menu of the top bar, which also holds "Ubah kata sandi" and "Keluar". The collapsed sidebar is a 72 px icon rail with one icon per group (title tooltips, the same selected style): pointing at an icon opens a flyout beside it with the screens of the group, as in KebunPRO (`docs/design-system.md`, section 2). The shell is fixed to the window: the sidebar and the top bar never move and only the content scrolls (`docs/design-system.md`, section 2). The raw logo blue `#0878F4` is **not** used as a button fill: white on it is 4.2:1 and fails AA.
4. **Delta chips and gap text** (up/down comparisons) use the dark variants: `brand.green-dark` on `brand.green-tint` for up, `brand.pink-dark` on `brand.pink-tint` for down. A pink "down" is a comparison, not an error.
5. **Shape and depth:** cards, table containers, and dialogs use `rounded-2xl` (16 px) with a 1 px `line` border and a very light shadow; controls (buttons, inputs, selects) use `rounded-lg` (8 px). Dashboard cards come in four kinds: growth card (compact, delta chip top right), hero card (thick left accent, soft gradient), mini card (4 px left accent, inline icon), transaction summary card (thin blue-pink-green line on top, icon above the title). Load bars are 6 px, track `surface-muted`, fill a blue gradient (`brand.blue-dark` to `brand.blue`); rank 1 uses blue to pink.
6. **Dashboard references:** the card kinds and bar styling follow the sales dashboard of the existing apotekerza web dashboard.
7. **Form controls as built (updated 2026-12-03, UI polish).** Input, select, and textarea: `surface` fill, a 1 px `line-control` border (3.51:1), `rounded-lg`, 32 px high with a pointer and **44 px below 768 px**; focus turns the border `brand.blue-dark` with a 2 px outline of the same colour; invalid has a `danger` border and a `FieldError` with an icon; disabled is `surface-muted`; the placeholder is `ink-muted` and shows an example ("Misalnya 0812 3456 7890"), never a repeat of the label. Switch: the track is `ink-muted` when off and `brand.green-dark` when on, the knob is `surface`. Checkbox: checked in `brand.green-dark`, like the switch. Segmented (a row of choices): a `line-control` border, the selected segment `brand.green-soft`, bold, with a `brand.green-dark` border so its edge is visible. Buttons, by emphasis: **primary** `brand.blue-dark` (hover `blue-deep`, pressed `blue-night`), **secondary** `surface` with a `line-strong` border (hover `brand.pink-tint`), **ghost** (tertiary) with a `brand.pink-tint` hover, **danger** `danger` with a white label (hover `danger-deep`) and **danger-ghost** for a menu item, **link** for text in a sentence. A disabled button uses `disabled-bg` and `disabled-text`; a running one (`loading`) keeps its colours and shows a ring that follows the label colour. Alerts use the tint of their tone with an icon (`CircleAlert`, `TriangleAlert`, `Info`, `CircleCheck`) so the tone is never colour alone. Badges use the tints with the dark variants of the same colour: `warning` for "Hak tinggi", never pink (pink is for hover; the one exception is the "Belum disimpan" dot of the form toolbar, `brand.pink-dark`, kept by the developer's choice on 2026-12-03; it is a decoration next to the words, so state is not colour alone). Field hints are `ink-muted` at 12 px; the account menu "Keluar" is `danger` text. Everything comes from tokens; `make check-design` rejects a colour literal, even in a comment.

### Font (decided 2026-12-02)

**Inter is bundled** (self-hosted), so every device shows the same letters and the app needs no internet connection or third-party font service. Inter is licensed under the SIL Open Font License, which allows bundling.

- **Weights:** 400 (text), 600 (labels, table headings, menu, page and card titles), 700 (the application name and the initial in the account chip). No other weight is loaded.
- **Subset:** Latin only (Indonesian needs nothing else).
- **Numbers:** money, quantity, and date columns use tabular figures (Tailwind `tabular-nums`, `font-variant-numeric: tabular-nums`) so digits line up.
- **Stack:** `"Inter"` first, then the system fonts already listed in `--font-sans` of `apps/web/src/index.css`, which stay as the fallback while the file loads.
- **How:** through the npm package `@fontsource/inter` (static files `latin-400`, `latin-600`, `latin-700`), imported once in the app entry so Vite emits the files with the build and nothing is fetched at run time from outside. Verify the package name and file names when installing.
- **Status:** implemented on 2026-12-02 (Prompt 1.6, step 3), together with the type and spacing scales in `docs/design-system.md` (open items). Printed receipts and labels use the same font, or the system monospace for thermal paper, decided when they are built.

## Open items

- **Contrast of control borders: resolved 2026-12-03** (UI polish, the developer approved `line-control`, 3.51:1). The card border `line` (1.27:1) stays light on purpose: it is decorative, and every card also has a heading and a fill.
- **`brand.pink-soft` is defined but unused** (see the token table); remove it from `index.css` or give it a job.
- **Raster vs vector:** `logo-mark.png` is not pixel-identical to `logo.svg` (about 0.5% of pixels differ along edges and small details), so prefer the SVG when exactness matters or the logo is shown large.
- A monochrome version (for thermal receipts) is not provided. Derive it from the SVG when first needed.
- The SVG `<title>` reads "Caring Hands Pharmacy Rx", not "Apotek Erza". The file is never edited here; the app sets its own accessible name ("Apotek Erza") on the element that shows the logo.
- Printed documents (receipt, drug label, purchase order) show the company (pharmacy) name and APJ details from `masterdata`, plus the logo from `source/logo.svg`.
