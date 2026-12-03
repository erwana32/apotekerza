# Design system

The one entry point for how the apotekerza web app looks and behaves: the app shell, the screen patterns, the shared components, language and formats, accessibility, and printing. **Colours, tokens, and the logo are not repeated here; they live in `docs/branding.md` and `apps/web/src/index.css`.** Read both before building or changing any screen.

- **Status:** In progress. The rules below describe the design **as built**: the shell, the shared UI blocks, Inter with its scales, the Dashboard blocks, and every screen of Phase 1 follow them. The developer asked on 2026-12-03 for the rules to be brought in line with the current design; what changed is listed in the Change log at the end of this document. The review prototype is only a reference.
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

1. **Three colours, three jobs:** blue is action (primary button, link, focus) and the selected item of the sidebar, pink is hover (the soft tint, everywhere), green is on, selected, or confirmed in forms (active tab underline, switch, selected segment, success). Red is only for errors and destructive actions. State is never carried by colour alone (`docs/branding.md`, interface rules 2 and 4).
2. **Calm and dense.** A pharmacy cashier and a back-office clerk both work for hours: flat surfaces, light borders, very light shadows, no decorative gradients beyond the ones `docs/branding.md` names.
3. **One pattern per kind of screen.** A new screen reuses the pattern in section 3 and the components in section 4. A second implementation of the same block is a defect; extract it to `shared/`.
4. **What the user cannot do, the user does not see.** Menu entries and write actions are filtered by permission; a direct URL shows the "Tidak punya akses" page.
5. **Indonesian for the user, English for the code** (section 5).

## 2. App shell

- **Layout:** `app/layouts/BaseLayout.tsx` is the signed-in shell: sidebar, top bar, content area. `/login` sits outside it.
- **Sidebar:** a light surface (`docs/branding.md`, interface rule 3, revised 2026-12-02) with no coloured stripe along the top edge (a stripe was tried on 2026-12-02 and removed), the logo as it is, small capital group headings with the group icon and a chevron (only the main menu has icons; the screens inside a group have none; a route declares it as `menu.groupIcon`), hover `brand.pink-tint`, the selected item on `brand.blue-tint`, bold, with its bar, icon, and label in `brand.blue-dark`, the colour of the primary buttons (the developer's choice of 2026-12-02, `docs/branding.md`, rule 3) and `aria-current="page"`. **The shell is fixed to the window** (decided by the developer on 2026-12-02, like the reference system): the sidebar and the top bar never move, only the content area scrolls, and the menu scrolls inside the sidebar. The browser's rubber-band effect at the ends of a page therefore moves the content only, never the sidebar or the bar. The document itself does not scroll; the root and the content area are positioned boxes, so hidden screen-reader text cannot make it taller, and a new screen starts at the top of the content area. Printing releases the fixed height so the whole content prints. It collapses to a 72 px icon rail with one icon per group and title tooltips (a group with one screen opens it, a group with several widens the sidebar with that group open) and can be expanded again on every screen, including POS.
- *Decided by the developer on 2026-12-02 (Prompt 1.6 review):* **every group opens and closes by itself, so any number of groups can be open at the same time.** A group heading only toggles; it never navigates. The group that holds the current screen is open when the route changes, but can be closed by hand. The open groups and the collapsed rail are remembered in `localStorage` wrapped in `try/catch`, and never required to render. In the rail every screen is an icon with a title tooltip, with a hairline between groups; the account is not in the rail but in the top bar.
- **Menu content:** derived from the route tree and filtered by permission (`shared/menu.ts`); never a hand-written list. Every entry belongs to a group. The first group is **Dashboard** (it will hold more screens; today only "Ringkasan"), followed by "Identitas" and "Master Data". The Dashboard page itself has no shortcuts: navigation is the sidebar's job.
- **Top bar and account menu (decided by the developer on 2026-12-02, after Odoo and the reference system):** from `md` up, a 56 px bar stays at the top of the content area (`surface`, a 1 px `line` border below). Its left side shows where the user is, the group and the screen of the current route (`Master Data / Produk`, also for the new, detail, and edit screens of that entry), and both crumbs are links: the group opens the first screen of that group (a group is not a screen itself), and the screen opens its list; on the list itself the last crumb is the current page and not a link. Its right side is the account menu (`AccountMenu`): the user's initial in a `brand.blue-tint` chip, the display name, and a chevron, opening a panel with the name and username, "Ubah kata sandi" (only with `identity.session.write`), and "Keluar" in the danger colour. The panel closes with Escape (focus returns to the button), a click outside, or a move to another screen. The sidebar has no user area. Below `md` the initial alone sits in the phone bar, between the title and the menu button. Room is left in the bar for later items (search, notifications, "Tentang"); a sticky form toolbar sticks to the top of the content area, flush under the bar (it sticks at the negative of the content padding).
- **POS stays inside the shell.** *Decided by the developer in the prototype review, recorded 2026-12-02:* the POS screens (`/pos`, Penebusan Resep) render in the same shell, so the sidebar still expands and collapses like on any other screen. `PosLayout` is the content layout of those screens (large touch targets, cart on one side, keyboard-type barcode input); it is not a separate full-screen page.
- **Page header:** `shared/components/PageHeader` gives the title, the subtitle, and the primary action. The title is the menu label of the screen (the Dashboard page is the one exception: titled "Dashboard", its menu entry is "Ringkasan" inside the group "Dashboard").
- **Responsive:** from `md` (768 px; a half-width window or a zoomed laptop screen is still above it) the sidebar is a fixed side panel, with the 72 px icon rail when collapsed. Below `md` (a phone) it is a bar of 56 px that stays at the top with the logo and a menu button; the menu opens as a panel under the bar with the full group list (never the icon rail), closes when a screen is chosen, with Escape, or by tapping the dimmed page, and the sticky form toolbar sits under the bar. The remembered collapsed state belongs to the wide layout only. Tables scroll inside their container, never the page.

## 3. Screen patterns

All of them follow ADR-0010 (Odoo-style list, form, history; no kanban).

**Actions (every screen)**
- One primary button per page. A list header has "… baru" (`CreateAction`, plus icon); a detail header has "Ubah" (`EditAction`) and, left of it, secondary actions with an icon (for example "Atur ulang kata sandi"); a list row has `EditAction` or, for a record that may only be opened, `ViewAction` ("Lihat", eye icon); the two row buttons have the same fixed width, so they line up in the column. The list toolbar actions (Kolom, Ekspor CSV, Cetak) all carry an icon. An action that ends sessions or cannot be undone is the `danger` variant and its dialog says what will happen. Titles of screens and menu labels are in sentence case ("Grup akses", "Pengguna baru").
- "Ubah" is an `EditAction`: in a page header the primary button with a pencil icon; in a list row a small outlined button with the pencil, whose accessible name carries the record ("Ubah Paracetamol 500 mg"). Never a bare text link. In a table that scrolls sideways the action column stays frozen at the right edge.

**List view**
- `ListToolbar` on top: search, filters, the "Kolom" menu when the list is wide, CSV export of the rows loaded, print. `LoadMore` pages by cursor.
- **Every list starts with a "No." column** (`NumberHeaderCell`, `NumberCell`): the position of the row in what is shown, counted from 1; it follows a search or filter and continues across the pages loaded with "Muat lebih banyak". It is a counter for reading and for talking about a row, not a record number, and it is not in the CSV export. In a list that scrolls sideways, "No." and the name are frozen at the left and the action at the right.
- **Wide lists show the everyday columns only** (about nine). The other columns are one click away under "Kolom" (`ColumnPicker` and `useColumnVisibility`; the choice is remembered per browser and a column that no longer exists is ignored). The menu lists every column in table order, with "Pilih semua" at the top (partly ticked while only some are shown, with a count) and the "No.", name, and action columns ticked and locked ("selalu tampil"), so the user sees the whole table. CSV export always carries every column. A list that loads many rows uses `Table stickyHeader` so the header stays while the rows scroll, and a list with many columns uses `Table scrollX`: one line per cell and frozen edges ("No." and the name at the left, the action at the right), so a table wider than its frame scrolls sideways instead of breaking money and codes over several lines.
- The table container is a card (`rounded-2xl`, 1 px `line` border). Money and quantities are right-aligned with tabular numbers, formatted through `shared/format`.
- A row opens its form. Inactive records are shown by a status badge and a filter, never deleted.
- **Empty, loading, and error states (`ListEmpty`, `Spinner`, `ListError`).** The empty state tells two causes apart: with a search or filter active it says "Tidak ada … yang cocok" and offers "Hapus pencarian dan filter"; otherwise it says "Belum ada …" and offers the create action as a **secondary** button (the header keeps the one primary). **Loading** uses `Spinner`. **Error** is an `Alert` with the Indonesian message of the error code, which says what to do next, and "Coba lagi".
- **A screen that cannot load** (detail, edit, create) shows `PageError`, not a bare alert: the page header (so the tab title and the way back stay), the message, and "Coba lagi" unless the record does not exist (404). While it loads, `PageLoading` shows the same header with the spinner. The 403 and 404 pages use the same panel with a button back to the Dashboard.
- **A session that ends** sends the user to the login page with "Sesi Anda sudah berakhir. Silakan masuk kembali." and returns them to the page they were on after signing in.

**Form view**
- **One pattern for every form.** Every create and edit form (Produk, Kontak, Aturan pajak, Pengguna, Grup akses, Apotek, Ubah kata sandi) has the same parts: a back link above the title, a `FormToolbar` with Batal and Simpan that stays on screen (and "Belum disimpan"), required marks, switches for yes/no settings, `FieldHint` and `FieldError`, and the browser's close-tab warning. A short form is two cards on a wide window (the data beside a smaller card with the roles, status, or groups); a form of one task, such as changing your own password, is one card of a limited width. The built-in Administrator group, which cannot be changed, shows no toolbar.
- Sections in a fixed order per resource (the module document's Screens section defines it, for example the three tabs of the product form). Each section is a card with a heading. **A form with more than about two screens of fields splits its sections into tabs** (`TabList`, `TabPanel`): every tab stays mounted, so the fields of a hidden tab are still saved and validated. A failed save opens the first tab that has an error, moves the focus to its first invalid field, and every tab shows how many fields need fixing (a number, not colour only).
- **After a save the form returns to its list** (create and edit, for every master: Produk, Kontak, Aturan pajak, Pengguna, Grup akses; the company has no list and stays on its detail), and the list shows a one-time success `Alert` ("Produk … disimpan.") that can be closed. The message travels in the router state (`flash` and `useFlashNotice` in `shared/list/flashState`, shown by `FlashNotice` above the `ListToolbar`) and is cleared from the history entry, so a reload does not show it again. A form never leaves the user on a half-empty detail screen after saving.
- **Fields, as a UX review decided on 2026-12-02.** A required field carries a red asterisk (`Label required`, drawn by CSS so the label text is unchanged); say so under the title of a new record ("Yang bertanda * wajib diisi"). A yes/no setting is a `Switch` with its name and one line of explanation, not a checkbox; a checkbox is for choosing among several items. Long text (notes, indication) is a `Textarea`. Related fields sit in one section; a value that belongs to one place is entered in one place (the selling price is entered only in the price section, never twice). Where a number needs a meaning, say it ("1 Strip = 10 Tablet"). The primary field of a record (the name) is full width.
- **Field messages (decided by the developer on 2026-12-02).** Under a field, a rule or unit the label cannot state is a `FieldHint`: an information icon and one short sentence at 12 px in the muted colour, always visible (never only on hover, so keyboard, touch, and screen-reader users get it). 12 px is the smallest reading size the design system allows, so the hint is made quiet by icon size, tight line height, and colour, not by shrinking the text further. A field that failed shows a `FieldError`: a warning icon and the Indonesian message in the danger colour, so the problem is not shown by colour alone. Both take the `id` that the field's `aria-describedby` points to. No hand-styled `<p>` under a field.
- **Read-only view.** A record opened without write permission is shown as values, never as a grey, boxed form that looks broken. A form with many fields (Produk) opens as the same form in view mode (`.view-mode`): disabled fields lose their box and grey, and the selected type and the switches stay at full strength. A short record (Kontak, Aturan pajak, Pengguna, Apotek) is a data card of label and value pairs. Both have the back link, the created/changed line, and the history.
- **Navigation and safety.** A form page has a back link to its list above the title (`PageHeader back`). Closing or reloading the tab with unsaved changes asks for confirmation (`useUnsavedChangesWarning`); moving inside the app is covered by the "Belum disimpan" note.
- **Use the width of the screen.** A form is not capped to a narrow column: on a wide window (from 1280 px) the two cards of a tab sit side by side (Informasi dasar beside Satuan), below that they stack; fields flow in two columns (three for the purchase rules, and for Informasi tambahan on a wide window). A tab never leaves its right half empty by construction.
- **Price calculator.** Where a record has a cost and a selling price per unit, the form offers the reference system's two-way calculator (`UnitMarginTable`): cost, selling price, profit, % margin, and % markup per unit, and changing the price, the margin, or the markup recomputes the other two. Margin and markup only help set the price and are never saved. Percent boxes use the comma and show no trailing zeros (`33,33`, `25`).
- **Toolbar (`FormToolbar`):** the tabs on the left and "Batal" and "Simpan" on the right, stuck to the top of the window while the form scrolls, so saving never needs a trip to the bottom. It shows "Belum disimpan" while the form has changes that are not saved. A read-only record has the tabs and no buttons. On a phone the buttons sit above the tabs. Every form has it, long or short (the built-in Administrator group, which cannot be changed, has none).
- The page shows who created and last changed the record, on one line under the title (`RecordMeta`: "Dibuat … oleh …", "Diubah … oleh …", and a status badge when the record has one; "Sistem" when there is no actor), not in a card of its own. Under it comes the `HistoryPanel` of the entity when the user may read the audit trail.
- **Validation:** Indonesian messages next to the field that failed (`details` of the API error names the field); a summary `Alert` only when the failure has no field. Schemas live in `schemas/` (`zod`).
- **Permissions:** without the write permission there is no save button and no toolbar; the record is shown as values (see "Read-only view").
- **Deferred features** (decided and documented in a module as deferred) are **not drawn** as disabled inputs. Decided by the developer on 2026-12-02 (design review): a field that does nothing is noise. They are written in the module document's Deferred section. A short one-line note is allowed only where a missing option would confuse the user (for example the dimmed "Jasa" segment, with the tooltip "Belum tersedia", in the row of product types). Never fake a feature.
- A destructive or irreversible action asks for confirmation in a `Dialog` that names what will happen. Deactivation is a status, not a delete.

**Documents** (purchase order, goods receipt, sale, and so on): status shown as a badge from the ADR-0010 lifecycle; a confirmed or posted document is read-only and is corrected by a reversing document; the server assigns the number when the document leaves `draft`; the page shows its history.

**Dashboard:** no shortcut menu (the sidebar is the only navigation). The four card kinds and load bars of `docs/branding.md`; delta chips use the dark variants on tints. Numbers come from the API, never computed from partial lists in the browser.

## 4. Shared components

Reuse these before writing anything new (`apps/web/src/shared/`):

| Block | Use |
|---|---|
| `ui/` (`Alert`, `Badge`, `Button`, `Card`, `Dialog`, `Input`, `Label`, `FieldMessage` (`FieldHint`, `FieldError`), `MoneyInput`, `Segmented`, `Select`, `Spinner` (and `EmptyState`), `Switch`, `Table`, `Tabs`, `TextLink`, `Textarea`, `Tooltip`) | Every basic control. **A short row of exclusive choices (up to about five, all worth seeing) is a `Segmented` control, not a select** (the product type); the selected segment is green and bold. **Every money field is a `MoneyInput`** (`Rp`, Indonesian format while typing, `,00` added when the user leaves the field, the plain API decimal string handed to the form; the comma is the decimal separator). Buttons: primary `brand-blue-dark` with a white label; secondary with a border; ghost (tertiary) and every list or tab hover `brand-pink-tint`; `danger` for what ends sessions or cannot be undone; a running action uses `loading` (disabled, `aria-busy`, a ring, the label in its running form); a link to a record in a table is a `TextLink`; a `Tooltip` is a short explanation on hover and keyboard focus (Escape hides it) that never holds the only copy of what a user must know; a `Dialog` keeps focus inside, returns it to the opener, and does not close on Escape or the backdrop while saving; confirm actions (for example Bayar, when built) `brand-green-soft` with `ink` text. A `Table` has `stickyHeader`, `scrollX`, and the `NumberHeaderCell` / `NumberCell` of the "No." column |
| `list/` (`ListToolbar`, `LoadMore`, `PrintButton`, `ColumnPicker`, `useColumnVisibility`, `FlashNotice`, `flashState`, `ListEmpty`, `ListError`) | Every list view |
| `history/` (`HistoryPanel`, `useEntityHistory`) | Record history on every master and document form |
| `components/` (`PageHeader`, `PageError`, `PageLoading`, `FormToolbar`, `RecordMeta`, `EditAction`, `CreateAction`, `ViewAction`, `PlaceholderPage`) | Page title row (with an optional `meta` line for `RecordMeta`); a detail, edit, or create screen that failed or is loading; the sticky tabs and save bar of a form; the one-line created/changed facts of a record; a not-yet-built route |
| `brand/AppLogo` | The only way to show the logo |
| `useMediaQuery`, `useUnsavedChangesWarning`, `useDebouncedValue` | Wide-or-phone layout, the close-tab warning of a form with changes, the delay of a search box |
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
- The selected state is bold and `aria-current`; status is a word in a badge, not only a colour. A field hint is always visible and an error has an icon; tabs, switches, and the row of choices are native or ARIA controls that work with the keyboard.
- Control borders use `line-control` (3.51:1), which meets the 3:1 of WCAG 1.4.11 (changed 2026-12-03). Buttons and inputs are 44 px high below 768 px so a finger can hit them.

## 7. Printing

Print is browser print CSS: `@media print` in `index.css` hides the shell, keeps the screen content, and releases the fixed height of the shell and the scroll of the content area so the whole content prints. Receipts (58/80 mm) and drug labels (etiket) have their own print CSS and show the pharmacy name, APJ details, and the logo as `docs/branding.md` says.

## 8. Enforcement

- `make check-design` (part of `make check`) fails when a colour literal appears in `apps/web/src` outside `index.css` and tests (a code comment counts too), or when an accent-only colour (`brand-blue`, `brand-pink`, `brand-green`) is used for text.
- The `reviewer` agent walks the UI checklist of the skill `review-change`.
- Anything this document says that a script cannot check (patterns, empty states, deferred features) is checked at review.

## Open items

- **Type scale:** Inter is bundled (decided 2026-12-02, `docs/branding.md`, "Font"). Implemented on 2026-12-02 (Prompt 1.6, step 3) with the following Tailwind classes:
  - Heading 1 (page title): `text-2xl font-semibold` (24 px / 600)
  - Heading 2 (card/section title): `text-base font-semibold` (16 px / 600)
  - Body: `text-sm` (14 px / 400)
  - Table: `text-sm tabular-nums` (14 px / 400, tabular figures for money, quantity, date)
  - Caption / helper: `text-xs text-ink-muted` (12 px / 400)
- **Spacing and density scale:** defined on 2026-12-02 (Prompt 1.6, step 3):
  - Controls: 36 px high (`h-9`) for inputs, selects, and buttons; small buttons 28 px (`h-7`); the primary button darkens on hover (`brand-blue-deep`, pressed `brand-blue-night`), never to the light blue, which fails contrast with a white label; below 768 px inputs, selects, and buttons are 44 px (36 px for small buttons). Table rows are about 40 px (`py-2.5`). Decided by the developer on 2026-12-02 (design review), after Odoo (33 px) and the reference system.
  - Tight (forms): `gap-2`, `px-3 py-2` on inputs
  - Normal (cards, lists): `gap-3`, `p-4`, `px-3 py-2`
  - Comfortable (dialogs): `gap-4`, `p-5`
  - Outer page: `p-4 md:p-6 lg:p-8`
- **POS touch sizes:** the minimum touch target and cart layout are defined when the POS screens are built (Phase 3).
- **Dark mode:** not planned for version 1.

## Changing this document

A change to a pattern, the shell, or a shared component updates this document in the same change (`docs/README.md`, "Keeping documents current"); a colour or token change updates `docs/branding.md` and `apps/web/src/index.css`.

## Change log

- **2026-12-03, UI polish pass (audit and approval by the developer).** Contrast: control borders `line-control` 3.51:1, primary hover `blue-deep` and pressed `blue-night`, `danger-deep`, disabled tokens, a `scrim` and explicit shadow tokens (`docs/branding.md`). Colour rules: hover is pink tint everywhere (secondary buttons and table rows included), pink no longer marks a state badge ("Hak tinggi" is `warning`), except the "Belum disimpan" dot, which stays `brand.pink-dark` by the developer's choice and always has its words beside it, checkboxes are green. Buttons: `loading`, disabled and pressed looks, ghost and danger-ghost, `icon` and `menu` sizes, 44 px targets below 768 px, `TextLink`. Errors: `Alert` with icons, `PageError`, `PageLoading`, `ListError`, `ListEmpty` (no data vs no match), a session-expired notice, one success style, error messages that say what to do, a safer `Dialog`. Hints: `Tooltip`, plain-language hints, missing hints added. Header: `PageHeader meta`, the same `RecordMeta` on every edit page. Sidebar: icons only on the main menu (the groups), none on the screens inside them. Not changed: the card border `line`, contact and tax-rule lists keep the plain table, row height 49 px.
- **2026-12-03, rules aligned with the built design (the developer's request).** Hover is the soft pink tint everywhere; `brand.pink-soft` is defined but unused. The sidebar selected item is blue (the colour of the primary buttons), and green is for on, selected, and confirmed states in forms (tab underline, switch, segment, success); the three colours and their jobs were restated accordingly. The sidebar has no coloured stripe and no user area; the account lives in the top bar. The shell is fixed to the window and only the content area scrolls. Section 3 was reordered into Actions, List view, and Form view (field messages and the one pattern for every form had been filed under List view); every form has the toolbar, so the "short form may keep one save button" exception was removed; the "Jasa" example, the frozen columns of a wide table, and the print behaviour were corrected; a duplicate rule on helper text was merged into "Field messages". `docs/branding.md` gained rule 7 (form controls as built) and two open items: the 1.6:1 border of controls (below the 3:1 of WCAG 1.4.11, recorded as a known gap, not decided) and the unused `pink-soft`.
