# Module: masterdata

Shared kernel: contacts, products, tiered units, tax, and the `company` (the pharmacy). The only module every other module may import.

- **Status:** Stable (backend done in Phase 1.4; screens done in Phase 1.5, completed by Prompts 1.7 and 1.8 and the price sort; the Phase 1 exit criteria were met on 2026-12-30)
- **Depends on:** `identity`
- **Table prefix:** `ms_` (one schema, ADR-0001). The tables were created as `masterdata_*` and renamed to `ms_*`, with their constraints, indexes, and function, by `20261203090000_platform_rename_table_prefixes.sql` (decided by the developer on 2026-12-03; prefix codes in `docs/conventions/naming.md`)

## Responsibilities

- **Company (apotek):** `ms_companies`, one row in version 1 with `parent_id` empty, holding the licence number (SIA) and the APJ details: name (`pharmacist_in_charge`), SIPA, and STRA. A branch (cabang) is a child row (`parent_id`); a legal entity owning several pharmacies is their parent row. `company_id` is the only scope column (ADR-0001). The default company is a fixed, documented id (see "Default company id" below); this module's migration creates that row, and tables created earlier (`id_users`, `id_audit_log`) get their foreign key to it here.
- **Contacts:** suppliers (including PBF) and customers in `ms_contacts`. A contact carries the roles `is_supplier` and `is_customer` (at least one is true; one contact may be both), and `is_pbf` marks a supplier that is a PBF (a CHECK rejects `is_pbf` without `is_supplier`, because PBF-only rules for regulated purchase orders are `Needs APJ confirmation` and decided later). Fields: name, address, phone, email, notes, `is_active`; the name is not unique. Patients and doctors are **not** here: they belong to `pharmacy` (sensitive data).
- **Products:** one definition per sellable item. The full field list, rules, and screens are in "Product master detail" below (decided 2026-12-01 from the review prototype; the prototype is a reference and may still change).
- **Units:** tiered units with conversion factors (box → strip → tablet). Stock is stored in the smallest unit; selling price is defined per unit. The unit itself is chosen from the unit master (2026-12-03).
- **Product categories:** `ms_product_categories`, a name and an active flag. A product has zero or more, at most 3; categories are not seeded (decided 2026-12-03).
- **Units master:** `ms_units`, a name and an active flag, seeded with a curated starter list, one row per company (decided 2026-12-03). The conversion factor and the selling price stay on the product's unit row. Neither master is hard-deleted: deactivate instead.
- **Warehouses:** `ms_warehouses`, a name, an optional head (*kepala gudang*, free text), an active flag, and a default flag. Every company has exactly one default warehouse; the migration seeds one default named "Gudang Utama" for every company row that exists. The flag is **read-only in the API and has no UI control**: there is no "Jadikan gudang utama" action and no default badge. Changing a default is an application-code or migration operation that sets the new flag and clears the old one in one atomic transaction; the default cannot be deactivated (decided 2026-12-02, revised 2026-12-05). No company-creation operation exists in version 1, so **when one is added it must create the company's default warehouse in the same transaction**. Details in "Warehouses and racks" below.
- **Racks:** `ms_racks`, a name and an active flag, nothing else and **no relation to a warehouse** (decided 2026-12-03 after the reference screens showed that a rack is only a name). A product has zero or one rack; racks are informational only (where the product is shelved). Name unique per company case-insensitively; deactivate instead of delete.
- **Tax:** VAT is configuration per product (taxable or not, rate editable). Rates are not hard-coded. `Needs APJ confirmation` / accountant confirmation for which products are taxable.

## Rules

- `min_stock` and `max_stock` live on the product master and are the baseline for the Defecta (owned by `purchase`): at or below `min_stock` means reorder, above `max_stock` means do not.
- `min_stock` and `max_stock` are **entered on the product master form** (masterdata), not on the Defecta. Decided by the developer: both must be entered and stored in the **smallest unit** of the product (the form shows the unit name next to the field and accepts no other unit). Also decided (2026-11-25, developer accepted the recommendation): both are optional (empty means the product is not part of the Defecta); `max_stock` must be greater than or equal to `min_stock`; version 1 has one value per product (a per-store value comes with multi-pharmacy).
- Product master is distinct from the **Product List** screen, which is a read-only join of master data and stock (a query joining `ms_products` with the stock tables of `inventory`).
- Deactivating a product never deletes it (history must stay readable). In the UI this is the status **Dijual** / **Tidak dijual** (`is_sold`): a product that is not sold is hidden from the POS and stays readable everywhere else.
- **APJ details on printed documents.** Documents that print the APJ (SP, drug label, receipt) take a snapshot of the APJ name, SIPA, and STRA when they are confirmed, so changing the APJ never rewrites an old document (ADR-0010). The snapshot is built by `purchase` and `pharmacy`, not here. Which documents must print them is `Needs APJ confirmation`.

## Product master detail

Reference: the HTML review prototype of 2026-12-01 (kept outside the repository). Status of everything in this section: **reference from the prototype, not final**. Decided by the developer on 2026-12-01 (accepted the recommendations): SKU is required and unique; one status flag `is_sold`; one barcode per product in version 1; HET and the reference cost live on the product, per smallest unit; NIE, indication, and active ingredient are optional. Categories and units come from the two masters decided on 2026-12-03 (see "Product categories and units").

### Fields

| Field (UI label) | Column | Rule |
|---|---|---|
| Tipe produk | `product_type` | `drug`, `medical_device`, `general_goods`. `service` (Jasa) is deferred |
| Nama produk | `name` | Required |
| SKU (kode produk) | `code` | Required, unique across the installation, normalised by trim and uppercase. The create form generates `<PREFIX>-<BODY>` from the type and name (see "SKU generation" below); the edit form has no generator |
| Nama pabrik | `manufacturer` | Optional text |
| Barcode | `barcode` | One per product in version 1, optional, unique when present. A barcode per unit is deferred |
| Pajak | `taxable` + tax rule | VAT per product, rate from `ms_tax_rules`. `Needs APJ confirmation` and accountant confirmation for which products are taxable |
| Lacak per batch | `tracks_batch` | Batch number and expiry are then required when receiving goods |
| Satuan terkecil (utama) | first row of `ms_product_units`, factor 1, chosen from `ms_units` by `unit_id` | Stock and cost are stored in this unit. It is **locked once the product has any stock movement** (checked by the `ms_product_has_stock_movements` function, which reads `stock_movements.product_id`; allowed by ADR-0001); a change of `unit_id` counts as a change of the smallest unit. `UpdateProduct` locks the product row first (`FOR NO KEY UPDATE`), so it waits for a receipt that is writing the first movement (2026-12-31) |
| Satuan bertingkat | rows of `ms_product_units`: `unit_id`, `conversion_factor`, `selling_price_amount` | The unit is chosen from `ms_units`; the factor and the price stay on this row. Factor is a whole number ≥ 2 counted in the smallest unit, strictly increasing from smaller to larger units; `unit_id` is unique per product, so two rows cannot pick the same unit; `selling_price_amount` is the default selling price per unit and is never negative. Price tiers (membership, minimum quantity) are deferred and get their own table referencing this one |
| Referensi harga pokok | `reference_cost_amount` | `numeric(18,2)` per smallest unit. A default cost that helps set the selling price. It is **not** used for profit: cost of goods sold always comes from the batch cost (`batch_unit_cost`) |
| HET (harga eceran tertinggi) | `het_amount` | `numeric(18,2)` per smallest unit, optional, only for `drug` and `medical_device`. The selling price of **every** unit must not exceed `het_amount × conversion_factor` (not only the smallest unit); checked whenever the HET or a unit price changes. `Needs APJ confirmation` whether HET is per smallest unit or per pack |
| Stok minimal / maksimal | `min_stock` / `max_stock` | See the rules above (smallest unit, optional, max ≥ min) |
| Periode pembelian | `buy_period_days` | Whole days, 0 means the default of 30. **Proposal, not decided:** it only feeds the target stock shown in the analysis screens and is not part of the Defecta formula in version 1 |
| Zat aktif | `active_ingredient` | Optional text |
| Bentuk dan kekuatan sediaan | `dosage_form` | Optional text, for example `Tablet 500 mg` |
| Kategori | rows of `ms_products_categories` | Zero or more categories chosen from the category master, at most 3; an inactive category already assigned stays on the product and is still shown |
| Rak penyimpanan | `rack_id` (uuid FK to `ms_racks`, nullable) | Zero or one rack chosen from the rack master; informational only. Only an active rack may be newly assigned; a product keeps an inactive rack already assigned. Replaces the free-text `rack` (decided 2026-12-02, revised 2026-12-03) |
| Status penjualan | `is_sold` | Default true |
| Memerlukan resep | `requires_prescription` | May be on or off for any class (decided by the developer on 2026-12-30, `Needs APJ confirmation`; before that the controlled classes forced it on, a rule removed by migration `20261230230000_masterdata_allow_prescription_off.sql`). The form turns it on when a controlled class (`prescription`, `oot`, `psychotropic`, `narcotic`, `precursor`) is chosen, and it can be turned off again; the warning "Obat ini memerlukan resep" shows on the form and in the list for a controlled class or when the switch is on |
| Golongan obat | `drug_class` | Decides the SP type. `Needs APJ confirmation` |
| NIE (nomor izin edar) | `registration_number` | Optional text |
| Indikasi, Catatan lainnya | `indication`, `notes` | Optional text |
| Tanggal input | `created_at` | Shown in the list |

Every change to a product is written to the audit log and shown in the form's history (ADR-0010). A unit price change is recorded per unit as `unit name` + `from → to`, so the history shows which price moved. A change of the category set or of a product unit is recorded with the category's or unit's name from the master; renaming a master row keeps every link, and later product history events show the new name (older audit rows keep the name at the time).

Decided by the developer on 2026-12-03: the 2026-12-02 free-text `category` and the free-text `unit_name` are replaced by the `ms_product_categories` and `ms_units` masters. The rules, seed list, and the migration of existing values are in "Product categories and units".

Decided by the developer on 2026-12-02 and revised on 2026-12-03: the free-text `rack` is replaced by `rack_id` from the new rack master, and a warehouse master is added. The tables, default-warehouse rule, migration of existing rack text, and operations are in "Warehouses and racks" below. Stock locations are **not** part of this decision; the open question is in `docs/modules/inventory.md` (Deferred).

### SKU generation

The create form offers "Buatkan SKU". The code is `<PREFIX>-<BODY>`:

1. `PREFIX` by `product_type`: `OB` for `drug`, `AK` for `medical_device`, `UM` for `general_goods`. The deferred `service` type has no prefix and is disabled in the form.
2. `BODY` comes from `name`: uppercase and strip diacritics. Any character that is not `A-Z` or `0-9` is a separator, except a `.` or `,` between two digits, which is removed (`1.000` → `1000`, `0,5` → `05`). Split where letters meet digits (`500mg` → `500`, `MG`). Each letter token keeps its first three letters (shorter tokens stay whole), but only the first four letter tokens are used. Every digit token is kept whole and all digit tokens are used. Tokens stay in their original order and are concatenated without a separator. If there are no letter or digit tokens, no code is generated and the button does nothing.
3. A collision appends `-2`, `-3`, … (smallest free suffix ≥ 2). Used codes are found with `ListProducts` where `search` is the base code; follow `nextCursor` until exhausted and keep only codes equal to the base or `base-N`. `ListProducts` search matches the SKU (`p.code ILIKE`), so this is reliable. The backend remains the last line of defence: `PRODUCT_CODE_TAKEN` is shown under the SKU field and the generator then proposes the next free suffix.
4. On the create form the code fills automatically once when the name field loses focus while SKU is still empty; "Buatkan SKU" regenerates on demand. A SKU typed by the user is never overwritten, and changing the name or type never changes a filled SKU. The edit form has no generator: renaming must not silently change a code printed on receipts. SKU stays editable as plain text.

Decided by the developer on 2026-12-02 (after testing the reference system syf01): this name-based SKU rule replaces the earlier `OBT-0001` / `ALK-0001` / `UMM-0001` "next free number" proposal. Examples: `AK-ZIGTEL10MG`, `OB-PAR500MG`, `OB-VITC1000MG`, `OB-AMOTRIFOR500MG`, `OB-DEX05MG`, `UM-MAS`.

### Who created and last changed a row

All nine masterdata tables with `updated_at` (`ms_companies`, `ms_contacts`, `ms_tax_rules`, `ms_products`, `ms_product_units`, `ms_product_categories`, `ms_units`, `ms_warehouses`, `ms_racks`) carry `created_by` and `updated_by`: nullable `uuid` foreign keys to `id_users(id)` `ON DELETE RESTRICT`, with no index (ADR-0010). The link table `ms_products_categories` has a composite primary key and no audit columns (naming convention §2). `NULL` means a system action, the company seed, or a row written before the columns existed. Users are deactivated, not deleted, so the reference stays valid.

- A service sets both from the authenticated session on insert (`created_by = updated_by`) and only `updated_by` on update, inside the same transaction as the audit event. Client input never chooses them.
- Detail and list screens read them from the row and show "Dibuat oleh" / "Diubah oleh". The store joins `id_users` to fetch `display_name` in the same query, so the API returns them as `{id, displayName}` or leaves them absent when NULL. Product unit rows carry the columns for attribution, but the API exposes only the product's two actors.
- This is the **latest** actor only. The full history still comes from `id_audit_log`; nothing is reconstructed from these columns. Deactivating a product or contact is an `update` action with `isSold`/`isActive` set to false, and also updates `updated_by`.

### Screens

The routes live in `apps/web/src/features/masterdata/routes.tsx` and join the app route tree. The sidebar group **Master Data** is derived from them and filtered by permission (`buildMenu` + `filterMenu`); a direct URL without the `.read` permission shows the existing "Tidak punya akses" page. Every route below has its real screen (Phase 1.5); `PlaceholderPage` remains in `shared/components` only for a route that is declared before its screen is built.

| Screen | Route | Permission | Notes |
|---|---|---|---|
| Produk (list) | `/masterdata/products` | `ms.product.read` | Menu entry. Product master, not the Product List of Phase 3. |
| Produk baru | `/masterdata/products/new` | `ms.product.write` | SKU generator runs only here. |
| Detail produk | `/masterdata/products/:productId` | `ms.product.read` | Read-only record with history. |
| Ubah produk | `/masterdata/products/:productId/edit` | `ms.product.write` | No SKU generator; SKU stays editable text. |
| Kategori produk (list) | `/masterdata/product-categories` | `ms.category.read` | Menu entry; small master, not seeded. Create and edit in the shared `MasterDialog`, no `/new` or `/:id/edit`. |
| Satuan (list) | `/masterdata/units` | `ms.unit.read` | Menu entry; small master, seeded. Same shared `MasterDialog`. |
| Gudang (list) | `/masterdata/warehouses` | `ms.warehouse.read` | Menu entry; small master, seeded with one default per company. Create and edit use the shared `MasterDialog` with the optional head field; no "Jadikan gudang utama" action and no default badge; no `/new` or `/:id/edit`. |
| Rak (list) | `/masterdata/racks` | `ms.rack.read` | Menu entry; small master, not seeded. Same shared `MasterDialog`: name and active flag only, no warehouse column. |
| Kontak (list) | `/masterdata/contacts` | `ms.contact.read` | Menu entry. |
| Kontak baru | `/masterdata/contacts/new` | `ms.contact.write` | Roles: supplier and/or customer, PBF only for a supplier. |
| Detail kontak | `/masterdata/contacts/:contactId` | `ms.contact.read` | Read-only record with history. |
| Ubah kontak | `/masterdata/contacts/:contactId/edit` | `ms.contact.write` | Deactivate, never delete. |
| Aturan pajak (list) | `/masterdata/tax-rules` | `ms.tax.read` | Menu entry; label "Aturan pajak". |
| Aturan pajak baru | `/masterdata/tax-rules/new` | `ms.tax.write` | No tax rule is seeded. |
| Detail aturan pajak | `/masterdata/tax-rules/:taxRuleId` | `ms.tax.read` | Read-only record with history. |
| Ubah aturan pajak | `/masterdata/tax-rules/:taxRuleId/edit` | `ms.tax.write` | Full replace. |
| Perusahaan | `/masterdata/companies` | `ms.company.read` | Menu entry; redirects to the detail of `companyId` from the session. No company list endpoint in version 1. |
| Detail perusahaan | `/masterdata/companies/:companyId` | `ms.company.read` | The one pharmacy: name, SIA, APJ, SIPA, STRA, address, phone, email, history. |
| Ubah perusahaan | `/masterdata/companies/:companyId/edit` | `ms.company.write` | No branch creation; `parentId` is not editable. |

- **List (Master produk):** server search by name, code, barcode, manufacturer, or active ingredient; `ListProducts` sorts by SKU (default), name, smallest-unit selling price, or reference cost, either way, with the SKU breaking ties, and filters by an inclusive range of either price (decided by the developer on 2026-12-30; a minimum above the maximum, or a cursor from another order, is `VALIDATION_FAILED`; on screen the headings Nama, Harga jual utama, and Harga pokok acuan sort, and the Filter dialog has the two price ranges); server filters for type, drug class, status, category, and rack (the "Filter" button opens a dialog; the active ones show as chips; the category field is shown only to a user with `ms.category.read` and the rack field only to one with `ms.rack.read`, each loading its master when the dialog opens and offering inactive entries too, marked "nonaktif", because products keep an inactive category or rack); the agreed columns are name, SKU, barcode, manufacturer, smallest unit, all units (largest factor first, joined with ` > `), categories (joined with a comma, off at first), reference cost, HET, main selling price (the factor-1 unit), rack (the name from `ms_racks`), min stock, status, drug class, created date, and the user who changed it. The table settings dialog ("Atur kolom tabel", opened from the icon inside the search box) lists every column in table order with "Pilih semua" on top, the name and the action shown as always on, and "Kembalikan bawaan"; the action column stays frozen at the right edge and "No." and the name at the left while the table scrolls sideways. The row action "Ubah" is a small outlined button with a pencil icon, followed by the "⋮" menu described below. A "No." column (the row position, from 1) comes first in every list and is not part of the CSV. These columns are on screen at first: the name (with the SKU as a small line under it), manufacturer, all units, main selling price, rack, status, drug class, and the action (the rack column shows the rack's name, not its id); the SKU as a column of its own and the rest are added in the table settings and the choice is remembered per browser (decided by the developer on 2026-12-02, design review). The header stays on screen while the rows scroll, and the list ends with a pager (10, 20, 50, 100, or 200 rows per page, 20 at first) instead of "Muat lebih banyak". CSV export of the loaded rows carries every agreed column, whatever is on screen, and print. Status is the badge "Dijual" / "Tidak dijual" from `isSold`, and the actor column shows `updatedBy.displayName` (or "Sistem" when absent). Bulk change and bulk add by CSV import are deferred (Phase 8).

- **UI polish (2026-12-03, no change to the API or the rules):** an empty list says "Belum ada produk" with a "Produk baru" button, or "Tidak ada produk yang cocok" with "Hapus pencarian dan filter" while a search or filter is active. The unavailable type reads "Jasa (segera)". The hints explain HPP, HET, and Defecta, and the hint that described the unused buy period was removed; the drug class field says that classes other than bebas and bebas terbatas require a prescription. The % Margin and % Markup headers carry their definitions as tooltips. Saving the company returns to its page with "Data apotek disimpan.". Error messages for product, unit, price, and company codes say what to do next.
- **Product form layout, decided by the developer on 2026-12-04 and built.** The shared `RecordLayout` block, the form and the list row menu all use it. The "Aksi" column has "Ubah" and a "⋮" menu: "Riwayat" (with `id.audit.read`, the whole trail in a dialog) and "Nonaktifkan" or "Aktifkan" (with `ms.product.write`, a named confirmation, then a fresh `GET` and a `PUT` of the full body with only `isSold` changed; no delete). Without either permission there is no "⋮". The product form becomes a page with the history in a side panel from 1280 px (about 65 % and 30 %, below the form on narrow windows; a new product uses the full width), and the fields regroup. Always on screen above the tabs: type, name, SKU (with its generator), drug class, categories, and the selling status. Tab "Satuan & harga": every unit on one row with its unit select (and "+"), its factor, and its selling price, then the reference cost and HET, and a "Lihat margin" toggle for the cost, profit, margin, and markup columns. Tab "Pembelian & stok": tax, "Lacak per batch", minimum and maximum stock, the purchase period. Tab "Detail": manufacturer, barcode, active ingredient, form and strength, NIE, rack, "Memerlukan resep", indication, notes. A failed save opens the first tab with an error, as today. The edit screen shows the latest 5 history entries with "Lihat semua"; the detail screen shows all of them. The product list gets a "⋮" menu on each row with **Riwayat** and **Nonaktifkan** or **Aktifkan** (a confirmation; it means `isSold` false or true, saved through `UpdateProduct` after reading the product again; there is no delete). No endpoint, permission, table, or error code changes. The design and the reasons are in `docs/design-system.md`, section 3. **Until it is built, the next entry (2026-12-02) and the entries after it describe what the code does.**
- **Form (2026-12-02; superseded for Produk by the 2026-12-04 entry above):** three tabs under a toolbar with Batal and Simpan that stays on screen, and a back arrow before the title (to "Produk"). "Umum": basic information (type as a row of choices, name, SKU with generator, barcode, manufacturer, tax, and the setting "Lacak per batch") beside the units. The units section holds a select of the unit master and the factor of each unit, and explains each factor ("1 Strip = 10 Tablet"); selling prices are not entered here. "Harga & pembelian": reference cost and HET, the price and margin calculator per unit (the only place the selling prices are entered), and the purchase rules (min, max, purchase period). "Informasi tambahan": active ingredient, form and strength, categories (a multi-select with removable chips, at most 3), rack, drug class, NIE, indication and notes as multi-line boxes, and the settings "Dijual" and "Memerlukan resep". Required fields carry a red asterisk (name, SKU, the unit of each row, and drug class while the type is Obat); yes/no settings are switches with a line of explanation. Every tab stays mounted, so a field in a hidden tab is saved and validated; a failed save opens the first tab with an error and each tab shows its error count (a selling-price error counts in "Harga & pembelian"). The browser asks for confirmation when the tab is closed with unsaved changes. The read-only detail shows the same form as a record: fields lose their box and grey, so it reads as values. After a successful create or edit the user returns to the product list, which shows "Produk … disimpan." once. The list scrolls sideways when more columns are shown, with the name column frozen.
- Prices are decimal strings; the price fields (each unit's selling price, reference cost, HET) show `Rp` and the Indonesian format while typed (`5000` becomes `5.000`, a comma starts the decimals, `,00` is added on leaving the field) and the form sends the plain string (`5000.00`), decided by the developer on 2026-12-02. HET is shown only for Obat and Alat kesehatan and every unit price must stay at or below HET × its conversion factor, with the error next to the offending unit row. The "Satuan & harga" tab hides the price calculator per unit behind "Lihat margin", after the reference system's "Lihat Margin" (decided by the developer on 2026-12-02): the unit's cost is the reference cost times its factor, and changing the selling price, the % margin, or the % markup recomputes the other two. Margin is profit over the selling price and markup is profit over the cost (cost 1.000 and margin 25 % give a markup of 33,33 % and a price of 1.333,33). The arithmetic is BigInt cents with percents scaled by 100 and rounded half away from zero; a margin of 100 % or more, a markup below -100 %, or a zero cost gives no price (the percent boxes are disabled while the reference cost is zero). Only the selling price is saved; margin and markup are never sent to the API. Min/max (`QuantityInput`: `5`, never `5.0000`) are entered only in the smallest unit, whose name is shown next to both fields (while that unit has no name yet, the labels say "satuan terkecil" instead of showing empty parentheses); `buy_period_days = 0` means 30 days and the Defecta does not use it yet.
- Without `ms.product.write` the product opens in view mode (values with a hairline, no box, no save button). `PRODUCT_CODE_TAKEN` is shown under the SKU field as "SKU sudah dipakai produk lain.", after which the generator proposes the next free suffix. Unit, factor, and price errors are shown next to the offending unit row, which the API names by `details.unitId`; `SMALLEST_UNIT_LOCKED` disables the smallest unit select (and its "+") with an explanation. A controlled `drug_class` forces `requiresPrescription` on and disables it; a drug without a class is rejected. Kategori is a multi-select of the category master and the units are selects of the unit master (2026-12-03). The create, edit, and read-only detail screens use this form; the detail shows the selling status badge next to the title, and who changed the product and when is in the `product` history (the latest 5 on the edit screen), not in the header.
- **Kategori produk and Satuan (small masters, decided 2026-12-03):** both have only the list route; create and edit use one shared block (`MasterDialog`), also used by the quick-add "+" on the product form and by Gudang and Rak in Prompt 1.8. The dialog has one field (name) with the hint "Pastikan kategori ini belum terdaftar." / "Pastikan satuan ini belum terdaftar." as a `FieldHint`, `PRODUCT_CATEGORY_NAME_TAKEN` / `UNIT_NAME_TAKEN` as a `FieldError` under the name, Batal and Simpan, and in edit mode the active switch and the latest 5 history entries (only with the audit permission). Without the write permission there is no create button and the row action is "Lihat", which opens the same dialog as values (`DataList`) with "Tutup". An empty list says how to create the first entry; categories are not seeded, units are. Each list has server search, the active filter (in the Filter dialog), the pager, CSV export of the loaded rows (Nama, Status, Dibuat oleh, Diubah oleh), and print; its columns are No., Nama, Status, Dibuat oleh, Diubah oleh, and the row action. The dialog titles are "Kategori produk baru" / "Satuan baru", "Ubah kategori produk" / "Ubah satuan", and "Detail …" for the read-only view, and a save shows "Kategori produk Vitamin disimpan." once above the list. The history under the fields needs `id.audit.read`. The audit entity strings are `product_category` and `unit`; the history shows `name`, `isActive`, and, on a product, the category set as a list of names (`categories`) and a row that moved to another unit as the two names (the older `category` free-text rows keep their label).
- **Product form and list (2026-12-03):** above the tabs Kategori is a multi-select with removable chips (each chip has a "Hapus kategori X" button that works by keyboard), at most 3 categories; at the limit the select is disabled and its "+" too. Rak is one select of `ms_racks` (the name as it is) with the same quick-add "+" and the same shared `MasterDialog`: it offers active racks plus the product's current one even when inactive. The smallest unit and every tiered unit are selects of `ms_units`, each with a quick-add "+" shown only with the master's `.write` permission; the "+" opens the shared `MasterDialog`, and the entry saved there is selected (in that row only, for a unit). The selects offer active entries plus the ones the product already has (shown with the word "nonaktif" on a chip), and a unit already used by another row is not offered again. An empty list with write permission shows a short hint with a link that opens the master screen in a new tab, so nothing typed in the form is lost. The create and edit screens need `ms.category.read`, `ms.unit.read`, and `ms.rack.read` to fill the selects (if any of those lists fails to load, the screen shows the usual error with "Coba lagi"); the rack quick-add additionally needs `ms.rack.write`. The read-only detail needs none of them, because it shows the categories, unit names, and rack name the product itself carries. The quick-add dialogs sit beside the form, not inside it, so saving one never saves the product. The product list gets a `categoryId` filter (product has that category) and a `rackId` filter (product has that rack, decided 2026-12-02); the rack filter is shown only to a user with `ms.rack.read`. Its CSV export carries a "Kategori" column with the category names and a "Rak" column with the rack name. The SKU generator reads only the product name and is unchanged.
- Deferred and not drawn in the form (the form shows no disabled inputs for them, decided on 2026-12-02): alternative selling prices (price tiers), online selling price and catalogue, sales commission.
- **Other masters (design review, 2026-12-02):** the Kontak, Aturan pajak, and Apotek forms follow the shared form pattern of `docs/design-system.md` (toolbar with Batal and Simpan, required marks, switches, hints and errors with icons): Kontak has the data card beside a "Peran dan status" card (role checkboxes and the active switch; address and notes are multi-line), Aturan pajak has the rule card beside a status card, and Apotek has identity beside APJ and a full-width contact and address card. Kontak, Aturan pajak, and Perusahaan show who created and last changed the record in the history (no longer in the page header); after a successful create or edit, Kontak and Aturan pajak return to their list with a one-time message, like Produk (the company has no list and stays on its detail).
- **Produk baru (draft):** unsaved input of a new product is kept in this browser and offered again; Batal and saving discard it. An edit keeps no draft, so an old copy cannot overwrite a newer record. "Pajak" is on the identity card, preselected from the default of "Pengaturan > Umum".
- **Aturan pajak (list):** `ListTaxRules` is unpaged, so name search and the active/inactive filter run on the loaded rows; CSV export covers those rows, and print uses the shared button. An empty list says how to create the first rule, because none is seeded. The form edits the name, a decimal-string rate from 0 to 100 with a dot as the decimal separator, and the active switch; `TAX_RULE_NAME_TAKEN` is shown next to the name field. Detail and edit pages show the `tax_rule` history and "Dibuat oleh" / "Diubah oleh". A rule is deactivated, never deleted.
- **Kontak (list):** server search and server supplier/customer filters; the PBF filter runs on the loaded rows (web decision 4; the screen shows no hint about it, by the developer's choice on 2026-12-03). CSV export covers the loaded rows, and print uses the shared button. The form requires at least one of `isSupplier` / `isCustomer` and allows `isPbf` only for a supplier, both with Indonesian field messages; detail and edit pages show the `contact` history and "Dibuat oleh" / "Diubah oleh". **The phone number of a contact** is digits only, starts with 08, and has 10 to 13 digits in all (decided by the developer on 2026-12-03). The form drops every other character as it is typed and shows the rule as a hint; the API repeats the check (`VALIDATION_FAILED`, field `phone`), in `ValidateContact`. It is not a database CHECK, so rows saved before the rule stay readable and are corrected the next time they are edited. **The email of a contact**, when given, must be a plain address such as `nama@contoh.id` (letters, digits, and `. _ % + -` in the name, never first, last, or doubled; dotted domain; a top-level domain of at least two letters; at most 254 characters), checked by the form and by the API (`VALIDATION_FAILED`, field `email`), also not as a CHECK. The phone and email of the company are not covered: the phone may be a landline. A contact is deactivated, never deleted.
- **Perusahaan:** the menu route `/masterdata/companies` redirects to the detail of `companyId` from the session, because version 1 has no company list endpoint. The detail shows name, SIA, APJ name, SIPA, STRA, address, phone, email, status, the two actors, and the `company` history. The edit form changes those fields (no `parentId`: branch creation is deferred) and shows `LICENCE_NUMBER_TAKEN` next to the SIA field. A later change to SIA or APJ data does not rewrite a confirmed document, which snapshots them (ADR-0010).

## Product categories and units

Decided by the developer on 2026-12-03, replacing the free-text `category` on products and the free-text `unit_name` on product units. A category and a unit are each a name and an active flag, nothing else: no tree, colour, code, or hard delete. A product has zero or more categories (at most 3); its smallest unit and every tiered unit are chosen from the unit master, while the conversion factor and the selling price stay on the product's unit row.

### Tables

| Table | Columns | Rules |
|---|---|---|
| `ms_product_categories` | `id` (uuid PK), `company_id` (uuid FK to `ms_companies`, `ON DELETE RESTRICT`), `name` (text), `is_active` (boolean, default true), `created_at`, `created_by`, `updated_at`, `updated_by` | `name` is trimmed, 1–60 characters, unique per company case-insensitively; deactivate (`is_active = false`) instead of deleting. Unique index `ms_product_categories_company_id_lower_name_key` on `(company_id, lower(name))`. |
| `ms_units` | Same columns as the category table | Same name rules and unique index `ms_units_company_id_lower_name_key`; seeded, never hard-deleted. |
| `ms_products_categories` | `product_id` (uuid FK to `ms_products`, `ON DELETE RESTRICT`), `category_id` (uuid FK to `ms_product_categories`, `ON DELETE RESTRICT`) | Composite primary key `(product_id, category_id)`, no surrogate `id` and no audit columns; index `ms_products_categories_category_id_idx` on `category_id` for the `ListProducts` filter. |
| `ms_product_units` | The existing row plus `unit_id` (uuid FK to `ms_units`, `ON DELETE RESTRICT`) replaces `unit_name` | The unique index moves from `(product_id, lower(unit_name))` to `(product_id, unit_id)`, named `ms_product_units_product_id_unit_id_key`; the factor-1 partial unique index and the `product_id` index stay. |

Database objects are named explicitly after their table (`docs/conventions/naming.md` §2). Both masters carry the audit columns of the other masterdata tables; the link table does not.

### Assignment rules

Only active categories and units may be **newly** assigned to a product; an entry deactivated later stays on every product that already has it and is still shown there. The product form offers active entries plus the ones the product already has. An inactive id sent to create or update is `PRODUCT_CATEGORY_INACTIVE` / `UNIT_INACTIVE`; an unknown id or an id of another company is `PRODUCT_CATEGORY_NOT_FOUND` / `UNIT_NOT_FOUND`. Renaming a master row keeps all links and changes the name shown in later product history events; older audit rows keep the name at the time. Product create and update replace the full set of categories in one transaction. The product's audit event records a change of the set as `categories` with `from` and `to` as lists of names (ordered by name), and a row that moves to another unit of the master as `unitName.<old name>` with the two names; renaming a master entry on its own is not a product change.

### Seed units

Categories are **not** seeded. Units are seeded with one row per company row that exists, with this exact spelling (decided 2026-12-03, approved list): Ampul, Blister, Botol, Box, Buah, Bungkus, Dus, Kaplet, Kapsul, Lembar, Lusin, Pcs, Pot, Renteng, Sachet, Strip, Supp, Tablet, Tube, Vial. Seeding is idempotent: a name that already exists for the company case-insensitively is reused with the starter spelling, and no row is duplicated.

### Migration of existing free-text values

Products and product units have no `company_id` in version 1 (ADR-0001), so every migrated category and unit name is created for the fixed default company `0193b7a0-0000-7000-8000-000000000002` (agreed 2026-12-03; adding `company_id` to products is out of this slice, so with branch companies the product's assignments still reference the default company's master rows). One add-only migration: (1) create the two masters and the link table; (2) seed starter units for every company row; (3) copy every distinct trimmed `ms_products.category` value case-insensitively, keeping the first spelling seen by `created_at` then `id`, into categories for the default company, and link each product to its category; (4) copy every distinct `ms_product_units.unit_name` that does not match a starter unit case-insensitively into `ms_units` for the default company, again keeping the first spelling by `created_at` then `id`; (5) set `unit_id` on every product unit row, reusing the starter spelling for a case-insensitive match; (6) drop `ms_products.category`, `ms_product_units.unit_name`, and the constraints and index that referred to them; (7) grant the four new permissions to Administrator. The SQL is shown for review before it is run.

### Operations

`List` (name search, `isActive` filter, keyset `limit`/`cursor`), `Create`, `Get`, and `Update` (rename and active flag) for each master; no `Delete` (deactivate instead). The endpoint table and permissions are in "Endpoints" and "Permissions" below. The audit entity strings are `product_category` and `unit`.

## Warehouses and racks

Decided by the developer on 2026-12-02 after reviewing the reference system (syf01): both masters are needed — a warehouse has a name and a head (*kepala gudang*), and a rack is chosen from a master, one rack per product. Revised on 2026-12-03: in the reference a rack is only a name ("Gudang Utama - Rak 1" is typed by hand), so in apotekerza a rack has **no relation to a warehouse**. Stock locations are not part of this decision: see the open question in `docs/modules/inventory.md` (Deferred), which must be answered before the first inventory migration.

### Tables

| Table | Columns | Rules |
|---|---|---|
| `ms_warehouses` | `id` (uuid PK), `company_id` (uuid FK to `ms_companies`, `ON DELETE RESTRICT`), `name` (text), `head_name` (text, nullable), `is_active` (boolean, default true), `is_default` (boolean, default false), `created_at`, `created_by`, `updated_at`, `updated_by` | `name` is trimmed, 1–60 characters, unique per company case-insensitively: unique index `ms_warehouses_company_id_lower_name_key` on `(company_id, lower(name))`. `head_name` is free text, trimmed, 0–80 characters; empty means NULL. Exactly one default per company: partial unique index `ms_warehouses_company_id_is_default_key` on `(company_id) WHERE is_default`. CHECK `ms_warehouses_default_active` (`NOT is_default OR is_active`) prevents deactivating the default even by direct SQL. Deactivate instead of delete. |
| `ms_racks` | `id` (uuid PK), `company_id` (uuid FK to `ms_companies`, `ON DELETE RESTRICT`), `name` (text), `is_active` (boolean, default true), `created_at`, `created_by`, `updated_at`, `updated_by` | Same name rules and unique index `ms_racks_company_id_lower_name_key` on `(company_id, lower(name))`; **no warehouse column**. Deactivate instead of delete. |
| `ms_products` | Existing row plus `rack_id` (uuid FK to `ms_racks`, `ON DELETE RESTRICT`, nullable) | Zero or one rack per product. Index `ms_products_rack_id_idx` on `rack_id`. The old free-text `rack` column is dropped in the same migration. |

`ms_warehouses` also has a unique `(id, company_id)` (`ms_warehouses_id_company_id_key`), so a stock movement can only name a warehouse of its own company (2026-12-31).

Every database object is named explicitly after its table (`docs/conventions/naming.md` §2). Both new masters carry the audit columns of the other masterdata tables; `ms_products` already has them.

### Default warehouse

Every company has exactly one default warehouse. The migration seeds one default named "Gudang Utama" for every company row that exists when it runs. `isDefault` is returned by the API as a **read-only** field: neither `CreateWarehouse` nor `UpdateWarehouse` accepts it, and the screen has no action or badge for it (decided by the developer on 2026-12-05). To change the default, application code or a migration sets `is_default = true` on the new warehouse and clears the old one **in the same transaction** — this is the "one atomic update". The partial unique index and the `ms_warehouses_default_active` CHECK enforce one active default; a code path that tries to deactivate or clear it returns `DEFAULT_WAREHOUSE_REQUIRED` (422). No company-creation operation exists in version 1; **when one is added, it must create the company's default warehouse in the same transaction** (decided 2026-12-02). It must also create the company's chart of accounts in that transaction (`docs/modules/finance.md`, `account_accounts`).

### Assignment rules

Only active warehouses and racks may be **newly** assigned; an entry deactivated later stays on every product that already has it and is still shown there. An inactive rack sent when creating or updating a product is `RACK_INACTIVE` (422); an unknown rack id or one belonging to another company is `RACK_NOT_FOUND` (404). Pickers show the rack name as it is — a user who wants the warehouse in the label types it into the name, as the reference does. Clearing the rack is allowed (`rackId: null`). A product's audit event records a rack change as `rackName` with the old and new names (`—` when empty); renaming a rack on its own keeps all links and changes the name shown in later product history events, while older audit rows keep the name at the time.

### Migration of existing free-text racks

Products have no `company_id` in version 1 (ADR-0001), so migrated racks are created for the fixed default company `0193b7a0-0000-7000-8000-000000000002`, the same id used by the category/unit migration (agreed 2026-12-03). One add-only migration: (1) create the two masters and their constraints; (2) seed one default "Gudang Utama" per existing company; (3) add nullable `rack_id` to `ms_products`; (4) copy every distinct trimmed `ms_products.rack` value case-insensitively, keeping the first spelling by `created_at` then `id`, into racks for the default company and skipping empty values; (5) set `rack_id` on each product to its rack; (6) drop the text column `rack` and the constraints and index that referred to it; (7) grant the four new permissions to Administrator. The SQL is shown for review before it is run.

### Operations, screens, and audit

`List` (name search, `isActive` filter, keyset `limit`/`cursor`), `Create`, `Get`, and `Update` for each master; no `Delete` (deactivate instead). A warehouse update changes the name, head, or active flag; `isDefault` is read-only. A rack is renamed or switched active only. `ListProducts` gains a `rackId` filter. Both screens are small masters using the shared `MasterDialog`: the warehouse dialog adds the optional head field only, with no default action and no default badge; the rack dialog has only the name and the active switch, and its list has no warehouse column. The audit entity strings are `warehouse` and `rack`.

## Default company id

Decided by the developer on 2026-12-01 (accepted the recommendation).

- **Value:** `0193b7a0-0000-7000-8000-000000000002`, in the same shape as the seeded Administrator group id (`...000000000001`). It never changes once any environment uses it.
- **One place in Go:** `DefaultCompanyID` in `internal/platform/ids`. `platform` may not import business modules, and every module may import `platform`, so identity, masterdata, and `cmd/createadmin` all use it without breaking the module boundaries (ADR-0001).
- **Kept in step with SQL:** the seed in the masterdata migration uses the same literal. An integration test asserts that the seeded `ms_companies` row has exactly `DefaultCompanyID`, so the two cannot drift.
- **Migration order (masterdata migration):** (1) create `ms_companies`; (2) seed the default company with invented placeholders for the name, licence number (SIA), and APJ, never real data (the real values are entered through the company screen); (3) insert a company row for every `company_id` that already appears in `id_users` or `id_audit_log` and has no row yet, because environments set up before this module used random ids (`source/learn.md` told people to use `uuidgen`); (4) only then add the foreign keys from `id_users.company_id` and `id_audit_log.company_id`. The audit log is append-only: its rows are never updated to fit the default.
- **`cmd/createadmin`:** `-company` is optional and defaults to `DefaultCompanyID`, which the migration seeds. The command checks that the company row exists and fails with a clear message when it does not; it is only needed for a branch (cabang) company.
- **Not configuration:** the id is not read from `.env`, so two environments can never disagree and a typo cannot split the data. A branch (cabang) is a child company with its own id; the default only names the first pharmacy (ADR-0001).

## Public interface

`GetProduct`, `ListProducts`, `GetUnitConversion`, `GetContact`, `GetCompany`, `GetTaxRule`, `GetWarehouse`, `GetRack`. `GetProduct` also returns the product's categories (ids and names) and its rack (id and name, or absent when none); `GetWarehouse` and `GetRack` are added for later modules (2026-12-02); `GetProduct` and `GetUnitConversion` keep returning unit names joined from `ms_units`, so other modules do not change (2026-12-03). Other modules import only `internal/masterdata` and use these methods; the types are aliases in `module.go`, so a caller never imports this module's `domain/`, `app/`, `httpapi/`, or `store/`. Its handlers read the session through identity's exported `SessionFromContext` and write history through identity's `RecordAuditTx` inside their transaction (`cmd/server/audit.go` adapts the event type).

The goods receipt of `purchase` reads `ms_contacts`, `ms_products`, `ms_product_units`, and `ms_units` directly in SQL (ADR-0001), and takes the product lock before it reads the units (2027-01-01). Cancelling a receipt added columns to `purchase_goods_receipts` and `stock_movements`, which changed this module's generated `store/gen/models.gen.go` but nothing it does (2027-01-01). The sale tables and PPN snapshot columns did the same on 2027-01-02; `pos` reads `ms_products` and `ms_product_units` directly (ADR-0001).

The cross-module contract for the smallest-unit lock is documented under "Satuan terkecil (utama)" above: `ms_product_has_stock_movements` reads `stock_movements.product_id` once inventory exists.

## Endpoints

All are under `/api/v1/ms/` and are guarded from the OpenAPI `x-permission`; there is no DELETE (records are deactivated).

| Endpoint | Operation | Permission |
|---|---|---|
| `GET /products` | `ListProducts` | `ms.product.read` |
| `POST /products` | `CreateProduct` | `ms.product.write` |
| `GET /products/{productId}` | `GetProduct` | `ms.product.read` |
| `PUT /products/{productId}` | `UpdateProduct` | `ms.product.write` |
| `GET /product-categories` | `ListProductCategories` | `ms.category.read` |
| `POST /product-categories` | `CreateProductCategory` | `ms.category.write` |
| `GET /product-categories/{productCategoryId}` | `GetProductCategory` | `ms.category.read` |
| `PUT /product-categories/{productCategoryId}` | `UpdateProductCategory` | `ms.category.write` |
| `GET /units` | `ListUnits` | `ms.unit.read` |
| `POST /units` | `CreateUnit` | `ms.unit.write` |
| `GET /units/{unitId}` | `GetUnit` | `ms.unit.read` |
| `PUT /units/{unitId}` | `UpdateUnit` | `ms.unit.write` |
| `GET /warehouses` | `ListWarehouses` | `ms.warehouse.read` |
| `POST /warehouses` | `CreateWarehouse` | `ms.warehouse.write` |
| `GET /warehouses/{warehouseId}` | `GetWarehouse` | `ms.warehouse.read` |
| `PUT /warehouses/{warehouseId}` | `UpdateWarehouse` | `ms.warehouse.write` |
| `GET /racks` | `ListRacks` | `ms.rack.read` |
| `POST /racks` | `CreateRack` | `ms.rack.write` |
| `GET /racks/{rackId}` | `GetRack` | `ms.rack.read` |
| `PUT /racks/{rackId}` | `UpdateRack` | `ms.rack.write` |
| `GET /contacts` | `ListContacts` | `ms.contact.read` |
| `POST /contacts` | `CreateContact` | `ms.contact.write` |
| `GET /contacts/{contactId}` | `GetContact` | `ms.contact.read` |
| `PUT /contacts/{contactId}` | `UpdateContact` | `ms.contact.write` |
| `GET /tax-rules` | `ListTaxRules` | `ms.tax.read` |
| `POST /tax-rules` | `CreateTaxRule` | `ms.tax.write` |
| `GET /tax-rules/{taxRuleId}` | `GetTaxRule` | `ms.tax.read` |
| `PUT /tax-rules/{taxRuleId}` | `UpdateTaxRule` | `ms.tax.write` |
| `GET /companies/{companyId}` | `GetCompany` | `ms.company.read` |
| `PUT /companies/{companyId}` | `UpdateCompany` | `ms.company.write` |

The handler takes `created_by`/`updated_by` from the signed-in session, never from the request body. Products and contacts are keyset-paginated (`code`, and `(lower(name), id)` respectively); tax rules are unpaged because the set is small.

## Permissions

`ms.product.read|write`, `ms.contact.read|write`, `ms.company.read|write`, `ms.tax.read|write`, `ms.category.read|write`, `ms.unit.read|write`, `ms.warehouse.read|write`, `ms.rack.read|write`. The first eight are granted to the built-in Administrator group by `20261201125000_identity_grant_masterdata_permissions.sql`; the four of 2026-12-03 are granted by their migration in the same way, and the four warehouse/rack ones by a new migration (2026-12-02 decision) in the same way. A permission declared in the spec but not granted is a failing integration test. The product form needs `ms.category.read`, `ms.unit.read`, and `ms.rack.read` for its selects; a quick-add "+" additionally needs that master's `.write`. The `rackId` filter on `ListProducts` is shown only to a user with `ms.rack.read`.

## Error codes

| Code | Status | Meaning |
|---|---|---|
| `PRODUCT_NOT_FOUND` | 404 | No such product. |
| `CONTACT_NOT_FOUND` | 404 | No such contact. |
| `COMPANY_NOT_FOUND` | 404 | No such company. |
| `TAX_RULE_NOT_FOUND` | 404 | No such tax rule. |
| `PRODUCT_CODE_TAKEN` | 409 | The SKU already exists (unique across the installation, case-insensitively). |
| `BARCODE_TAKEN` | 409 | Another product already uses the barcode (one per product in version 1). |
| `TAX_RULE_NAME_TAKEN` | 409 | The tax rule name already exists. |
| `LICENCE_NUMBER_TAKEN` | 409 | Another company already uses the licence number (SIA). |
| `SMALLEST_UNIT_REQUIRED` | 422 | The product has no unit with conversion factor 1. |
| `DUPLICATE_SMALLEST_UNIT` | 422 | More than one unit has conversion factor 1. |
| `UNIT_FACTOR_INVALID` | 422 | A conversion factor is below 1 or two units share one; `details.unitId` is the offending unit (2026-12-03: the name is not known before the database is read). |
| `UNIT_NAME_DUPLICATE` | 422 | Two rows of one product use the same unit of the unit master; `details.unitId` is that unit. The code keeps its name from the free-text era (2026-12-03). |
| `PRODUCT_CATEGORY_NAME_TAKEN` | 409 | Another category of the same company already uses this name (case-insensitively). |
| `PRODUCT_CATEGORY_NOT_FOUND` | 404 | No such category, or it belongs to another company. |
| `PRODUCT_CATEGORY_INACTIVE` | 422 | An inactive category cannot be newly assigned to a product. |
| `PRODUCT_CATEGORY_LIMIT_EXCEEDED` | 422 | A product cannot have more than 3 categories (decided 2026-12-03). |
| `UNIT_NAME_TAKEN` | 409 | Another unit of the same company already uses this name (case-insensitively); the master, not a product's unit row. |
| `UNIT_NOT_FOUND` | 404 | No such unit, or it belongs to another company. |
| `UNIT_INACTIVE` | 422 | An inactive unit cannot be newly assigned to a product. |
| `WAREHOUSE_NAME_TAKEN` | 409 | Another warehouse of the same company already uses this name (case-insensitively). |
| `WAREHOUSE_NOT_FOUND` | 404 | No such warehouse, or it belongs to another company. |
| `DEFAULT_WAREHOUSE_REQUIRED` | 422 | `UpdateWarehouse` with `isActive: false` on the default warehouse. Setting or clearing the default is only done in application code or a migration, in one transaction. |
| `RACK_NAME_TAKEN` | 409 | Another rack of the same company already uses this name (case-insensitively). |
| `RACK_NOT_FOUND` | 404 | No such rack, or it belongs to another company. |
| `RACK_INACTIVE` | 422 | An inactive rack cannot be newly assigned to a product. |
| `PRICE_EXCEEDS_HET` | 422 | A unit's selling price is above HET times its conversion factor; `details.unitId` is the offending unit. |
| `SMALLEST_UNIT_LOCKED` | 409 | The product already has stock movements, so its smallest unit cannot change. |
| `VALIDATION_FAILED` | 422 | A field rule failed; `details` names the field. |

## Deferred

Multi-company management UI (company picker, branch tree, consolidated reports), price tiers (membership, minimum quantity), bundles, product type `service`, barcode per unit and several barcodes per product, bulk product change and bulk add by CSV import, online catalogue, sales commission.

### Settings (ADR-0011)

Decided by the developer on 2026-12-30. Table `ms_settings`: one row per saved value of a company (`setting_group`, `setting_name`, `setting_value` as text, `setting_value_type` written from the definition, `platform` of `all`, `web`, `android`, or `ios`), unique per company, group, name, and platform (`ms_settings_company_id_group_name_platform_key`). Names, types, defaults, and limits are defined in `domain/model_setting.go`; a missing row means the default. **Peringatan Kadaluarsa** (a section of "Pengaturan > Umum", decided by the developer on 2026-12-30, replacing a single near-expiry day count), group `general`: `block_receipt_near_expiry` (off), `receipt_min_expiry_months` (3), `block_sale_near_expiry` (off), `sale_min_expiry_months` (3); months from 0 to 120. **Pajak bawaan produk** (decided 2027-01-01): `default_tax_rule_id` (text, not set at first) is the tax rule preselected in the form of a new product; it must be an active rule, and `ListTaxRules` sends it as `defaultTaxRuleId`, so the product form needs no right to read settings. The settings screen sends the saved value back when it cannot list the tax rules, so a save does not erase it. Existing products are not changed. Stock past its expiry date is **always** refused, at receipt and at sale. Stock expiring within the months is refused when the block is on, and accepted with a warning when it is off. Nothing reads these yet (goods receipt and POS of Phase 2 will). API: `GetGeneralSettings` (`ms.setting.read`) and `UpdateGeneralSettings` (`ms.setting.write`) at `/api/v1/ms/general-settings`, for the company of the session; the update replaces all values, a value outside its limits is `VALIDATION_FAILED`, and a change is in the history (entity `general_settings`, entity id = the company). Both permissions are granted to Administrator by `20261231091000_masterdata_grant_setting_permissions.sql`. Screen: `/masterdata/general-settings`; without `ms.setting.write` the values are shown only. "Perusahaan" is in the same menu group since 2026-12-30.
