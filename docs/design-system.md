# Design system

The one entry point for how the apotekerza web app looks and behaves: the app shell, the screen patterns, the shared components, language and formats, accessibility, and printing. **Colours, tokens, and the logo are not repeated here; they live in `docs/branding.md` and `apps/web/src/index.css`.** Read both before building or changing any screen.

- **Status:** In progress. The rules below are decided. `BaseLayout` and the shared UI blocks have not migrated to the interface tokens yet (Prompt 1.6 in `source/start-setup.md`, after Phase 1.5); screens built before that slice follow the same rules and use the tokens that already exist.
- **Review prototype:** `prototype-apotek-erp.html` (outside this repository) is a visual reference and may still change. The repository documents win over it.

## Where each rule lives

| Topic | Document |
|---|---|
| Logo, brand colours, interface tokens, the three colour jobs, sidebar colours, card shape and dashboard card kinds | `docs/branding.md` |
| Token values the code uses | `apps/web/src/index.css` (`@theme`) |
| The shell, screen patterns, components, language, accessibility, printing | this document |
| List, form, and history screens for documents (decision) | `docs/adr/0010-odoo-style-documents-screens-history.md` |
| Folder layout, routing, forms, server data, tests of the web app | `apps/web/AGENTS.md` |
| Names of files, routes, and identifiers | `docs/conventions/naming.md` |
| Indonesian terms | `docs/glossary.md` |

## 1. Principles

1. **Three colours, three jobs:** blue is action (primary button, link, focus), pink is hover, green is selected or confirmed. Red is only for errors and destructive actions. State is never carried by colour alone (`docs/branding.md`, interface rules 2 and 4).
2. **Calm and dense.** A pharmacy cashier and a back-office clerk both work for hours: flat surfaces, light borders, very light shadows, no decorative gradients beyond the ones `docs/branding.md` names.
3. **One pattern per kind of screen.** A new screen reuses the pattern in section 3 and the components in section 4. A second implementation of the same block is a defect; extract it to `shared/`.
4. **What the user cannot do, the user does not see.** Menu entries and write actions are filtered by permission; a direct URL shows the "Tidak punya akses" page.
5. **Indonesian for the user, English for the code** (section 5).

## 2. App shell

- **Layout:** `app/layouts/BaseLayout.tsx` is the signed-in shell: sidebar, content area, user area. `/login` sits outside it.
- **Sidebar:** frame `brand.blue-dark` with white text; the expanded group's items sit on a white rounded panel; collapsed groups are plain headings; hover is `brand.pink-soft`, the selected item is `brand.green-soft` and bold with `aria-current="page"`; the logo sits in a white circle (`docs/branding.md`, interface rule 3). The sidebar collapses to a 72 px icon rail with title tooltips and can be expanded again on every screen, including POS.
- **Menu content:** derived from the route tree and filtered by permission (`shared/menu.ts`); never a hand-written list. The first group is "Beranda" with **Dashboard**.
- **User area** (bottom left of the sidebar): the signed-in user, "Ubah kata sandi", and logout.
- **POS stays inside the shell.** *Decided by the developer in the prototype review, recorded 2026-12-02:* the POS screens (`/pos`, Penebusan Resep) render in the same shell, so the sidebar still expands and collapses like on any other screen. `PosLayout` is the content layout of those screens (large touch targets, cart on one side, keyboard-type barcode input); it is not a separate full-screen page.
- **Page header:** `shared/components/PageHeader` gives the title, the subtitle, and the primary action. The title is the menu label of the screen.
- **Responsive:** below the `lg` breakpoint the sidebar sits above the content. Tables scroll inside their container, never the page.

## 3. Screen patterns

All of them follow ADR-0010 (Odoo-style list, form, history; no kanban).

**List view**
- `ListToolbar` on top: search, filters, CSV export of the rows loaded, print. `LoadMore` pages by cursor.
- The table container is a card (`rounded-2xl`, 1 px `line` border). Money and quantities are right-aligned with tabular numbers, formatted through `shared/format`.
- A row opens its form. Inactive records are shown by a status badge and a filter, never deleted.
- **Empty state:** says what the list is and how to create the first record (for example tax rules, where nothing is seeded). **Loading** uses `Spinner`; **error** uses `Alert` with the Indonesian message of the error code.

**Form view**
- Sections in a fixed order per resource (the module document's Screens section defines it, for example the four sections of the product form). Each section is a card with a heading.
- The page shows "Dibuat oleh / Diubah oleh" from `createdBy` and `updatedBy`, and the `HistoryPanel` of the entity when the user may read the audit trail.
- **Validation:** Indonesian messages next to the field that failed (`details` of the API error names the field); a summary `Alert` only when the failure has no field. Schemas live in `schemas/` (`zod`).
- **Permissions:** without the write permission the fields are disabled and there is no save button.
- **Deferred features** (decided and documented in a module as deferred) are shown **disabled with a one-line note**, never hidden and never fake.
- A destructive or irreversible action asks for confirmation in a `Dialog` that names what will happen. Deactivation is a status, not a delete.

**Documents** (purchase order, goods receipt, sale, and so on): status shown as a badge from the ADR-0010 lifecycle; a confirmed or posted document is read-only and is corrected by a reversing document; the server assigns the number when the document leaves `draft`; the page shows its history.

**Dashboard:** the four card kinds and load bars of `docs/branding.md`; delta chips use the dark variants on tints. Numbers come from the API, never computed from partial lists in the browser.

## 4. Shared components

Reuse these before writing anything new (`apps/web/src/shared/`):

| Block | Use |
|---|---|
| `ui/` (`Alert`, `Badge`, `Button`, `Card`, `Dialog`, `Input`, `Label`, `Select`, `Spinner`, `Table`) | Every basic control. Buttons: primary `brand-blue-dark` with a white label; ghost and list hover `brand-pink-soft`; confirm actions (for example Bayar) `brand-green-soft` with `ink` text |
| `list/` (`ListToolbar`, `LoadMore`, `PrintButton`) | Every list view |
| `history/` (`HistoryPanel`, `useEntityHistory`) | Record history on every master and document form |
| `components/` (`PageHeader`, `PlaceholderPage`) | Page title row; a not-yet-built route |
| `brand/AppLogo` | The only way to show the logo |
| `format`, `csv`, `errorMessages` | id-ID numbers, money, dates (Asia/Jakarta); CSV with UTF-8 BOM; Indonesian error text |

A block used by two features moves to `shared/`. A new colour, radius, or shadow is a change to `docs/branding.md` and `index.css` first, never a literal in a component.

## 5. Language and formats

- All user-visible text is Indonesian; identifiers, code, and documents are English (`AGENTS.md`). Pharmacy terms follow `docs/glossary.md`.
- The home screen and its menu entry are named **Dashboard** (decided 2026-12-02), not "Dasbor".
- Numbers, money, and dates are formatted only through `shared/format`. Money and quantities are decimal strings in the API and are never converted to floating point for logic.
- Error messages come from `shared/errorMessages.ts`; the API's English `message` is never shown.
- Button labels are verbs ("Simpan", "Tambah produk"); a confirmation names the object.

## 6. Accessibility

- Text and controls meet WCAG AA (4.5:1 for normal text). The token table in `docs/branding.md` lists the computed contrast of every pair; do not pair a colour with text outside that table.
- The focus ring is `brand-blue-dark` (`index.css`); never removed.
- Every control is reachable and operable by keyboard; icon-only buttons and the collapsed rail have a visible tooltip and an accessible name.
- The selected state is bold and `aria-current`; status is a word in a badge, not only a colour.

## 7. Printing

Print is browser print CSS: `@media print` in `index.css` hides the shell and keeps the screen content. Receipts (58/80 mm) and drug labels (etiket) have their own print CSS and show the pharmacy name, APJ details, and the logo as `docs/branding.md` says.

## 8. Enforcement

- `make check-design` (part of `make check`) fails when a colour literal appears in `apps/web/src` outside `index.css` and tests, or when an accent-only colour (`brand-blue`, `brand-pink`, `brand-green`) is used for text.
- The `reviewer` agent walks the UI checklist of the skill `review-change`.
- Anything this document says that a script cannot check (patterns, empty states, deferred features) is checked at review.

## Open items

- **Type scale:** Inter is bundled (decided 2026-12-02, `docs/branding.md`, "Font"); implementation and one size scale (headings, body, table, caption) come with Prompt 1.6. Until then do not hard-code font sizes beyond the Tailwind scale.
- **Spacing and density scale:** not defined beyond the Tailwind defaults. Define it in Prompt 1.6.
- **POS touch sizes:** the minimum touch target and cart layout are defined when the POS screens are built (Phase 3).
- **Dark mode:** not planned for version 1.

## Changing this document

A change to a pattern, the shell, or a shared component updates this document in the same change (`docs/README.md`, "Keeping documents current"); a colour or token change updates `docs/branding.md` and `apps/web/src/index.css`.
