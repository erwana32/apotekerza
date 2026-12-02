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
5. **Derived assets** (favicon, PWA icons, receipt logo) are derived from `source/logo.svg`. A receipt printed on a thermal printer needs a monochrome version: derive it from the SVG by a documented step and never by hand-editing.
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
| `brand.green-dark` | `#0F7A00` | **5.52:1** | Success text. |

`brand.blue-dark` is the one colour allowed on a primary button and on a link, and white on it is 5.28:1, so both directions pass AA. The neutral text token is `--color-ink` `#0F172A` (17.9:1).

### Interface tokens (decided 2026-12-01, from the review prototype)

Added on top of the tokens above, all contrast values computed. They are the target look of the app shell and screens; `BaseLayout` and the shared UI blocks migrate to them when the screens are built (the prototype is a reference and may still change).

| Token | Hex | Contrast | Use |
|---|---|---|---|
| `brand.pink-soft` | `#F19BDA` | `ink` on it 8.88:1 | **Hover** background: menu items, group headings, tabs, ghost buttons, list options. Text on it is `ink` |
| `brand.green-soft` | `#A6E37A` | `ink` on it 11.81:1 | **Selected** state: active menu item, active tab underline, selected segment, current step, confirm buttons (Bayar). Text on it is `ink` |
| `brand.blue-tint` | `#EAF4FF` | `brand.blue-dark` on it 4.75:1 | Soft blue fills: info alerts, icon chips, badges |
| `brand.pink-tint` | `#FFF0F8` | `brand.pink-dark` on it 5.00:1 | Soft pink fills: "turun" chips, pink badges, high-privilege warnings |
| `brand.green-tint` | `#F1FBE8` | `brand.green-dark` on it 5.18:1 | Soft green fills: "naik" chips, success badges |
| `chart.green` | `#86D558` | 1.80:1 | Chart bars and fills only, never text. Softer than the neon `brand.green` over large areas |

Rules:

1. **Neutrals stay as chosen on 2026-11-30:** `ink` `#0F172A`, `ink-muted` `#55617A` (5.84:1 on `surface-muted`), `line` `#DFE5EE`, `line-strong` `#C3CDDC`, `surface-muted` `#F6F8FB`. The lighter muted text tried in the prototype (`#5F7896`) fails 4.5:1 on tinted backgrounds and is not used.
2. **Three colours, three jobs.** Blue = action (primary button, link, focus). Pink = hover. Green = selected or confirmed. Red (`danger`) stays only for errors and destructive actions. State is never conveyed by colour alone: the selected menu item is also bold and carries `aria-current="page"`.
3. **App shell sidebar:** frame `brand.blue-dark` `#0669D4` with white text (5.28:1, AA). The expanded group's items sit on a white rounded panel; collapsed groups are plain headings on the blue. Collapsed sidebar is a 72 px icon rail (title tooltips, active item in `brand.green-soft`). The logo sits in a white circle. The raw logo blue `#0878F4` is **not** used as a button or sidebar fill: white on it is 4.2:1 and fails AA.
4. **Delta chips and gap text** (up/down comparisons) use the dark variants: `brand.green-dark` on `brand.green-tint` for up, `brand.pink-dark` on `brand.pink-tint` for down. A pink "down" is a comparison, not an error.
5. **Shape and depth:** cards, table containers, and dialogs use `rounded-2xl` (16 px) with a 1 px `line` border and a very light shadow; controls (buttons, inputs, selects) use `rounded-lg` (8 px). Dashboard cards come in four kinds: growth card (compact, delta chip top right), hero card (thick left accent, soft gradient), mini card (4 px left accent, inline icon), transaction summary card (thin blue-pink-green line on top, icon above the title). Load bars are 6 px, track `surface-muted`, fill a blue gradient (`brand.blue-dark` to `brand.blue`); rank 1 uses blue to pink.
6. **Dashboard references:** the card kinds and bar styling follow the sales dashboard of the existing apotekerza web dashboard.

### Font (decided 2026-12-02)

**Inter is bundled** (self-hosted), so every device shows the same letters and the app needs no internet connection or third-party font service. Inter is licensed under the SIL Open Font License, which allows bundling.

- **Weights:** 400 (text), 600 (labels, table headings, menu), 700 (page and card titles). No other weight is loaded.
- **Subset:** Latin only (Indonesian needs nothing else).
- **Numbers:** money, quantity, and date columns use tabular figures (Tailwind `tabular-nums`, `font-variant-numeric: tabular-nums`) so digits line up.
- **Stack:** `"Inter"` first, then the system fonts already listed in `--font-sans` of `apps/web/src/index.css`, which stay as the fallback while the file loads.
- **How:** through the npm package `@fontsource/inter` (static files `latin-400`, `latin-600`, `latin-700`), imported once in the app entry so Vite emits the files with the build and nothing is fetched at run time from outside. Verify the package name and file names when installing.
- **Status:** decided, not yet implemented. It is done in the slice that migrates `BaseLayout` and the shared UI blocks to the interface tokens (Prompt 1.6 in `source/start-setup.md`, after Phase 1.5); that slice also fixes one size scale (`docs/design-system.md`, open items). Printed receipts and labels use the same font, or the system monospace for thermal paper, decided when they are built.

## Open items

- **Raster vs vector:** `logo-mark.png` is not pixel-identical to `logo.svg` (about 0.5% of pixels differ along edges and small details), so prefer the SVG when exactness matters or the logo is shown large.
- A monochrome version (for thermal receipts) is not provided. Derive it from the SVG when first needed.
- The SVG `<title>` reads "Caring Hands Pharmacy Rx", not "Apotek Erza". The file is never edited here; the app sets its own accessible name ("Apotek Erza") on the element that shows the logo.
- Printed documents (receipt, drug label, purchase order) show the company (pharmacy) name and APJ details from `masterdata`, plus the logo from `source/logo.svg`.
