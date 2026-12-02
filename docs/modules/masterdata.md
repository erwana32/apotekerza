# Module: masterdata

Shared kernel: contacts, products, tiered units, tax, and the `company` (the pharmacy). The only module every other module may import.

- **Status:** In progress (backend done in Phase 1.4; screens done in Phase 1.5; Stable when the Phase 1 exit criteria are met)
- **Depends on:** `identity`
- **Table prefix:** `masterdata_` (one schema, ADR-0001)

## Responsibilities

- **Company (apotek):** `masterdata_companies`, one row in version 1 with `parent_id` empty, holding the licence number (SIA) and the APJ details: name (`pharmacist_in_charge`), SIPA, and STRA. A branch (cabang) is a child row (`parent_id`); a legal entity owning several pharmacies is their parent row. `company_id` is the only scope column (ADR-0001). The default company is a fixed, documented id (see "Default company id" below); this module's migration creates that row, and tables created earlier (`identity_users`, `identity_audit_log`) get their foreign key to it here.
- **Contacts:** suppliers (including PBF) and customers in `masterdata_contacts`. A contact carries the roles `is_supplier` and `is_customer` (at least one is true; one contact may be both), and `is_pbf` marks a supplier that is a PBF (a CHECK rejects `is_pbf` without `is_supplier`, because PBF-only rules for regulated purchase orders are `Needs APJ confirmation` and decided later). Fields: name, address, phone, email, notes, `is_active`; the name is not unique. Patients and doctors are **not** here: they belong to `pharmacy` (sensitive data).
- **Products:** one definition per sellable item. The full field list, rules, and screens are in "Product master detail" below (decided 2026-12-01 from the review prototype; the prototype is a reference and may still change).
- **Units:** tiered units with conversion factors (box → strip → tablet). Stock is stored in the smallest unit; selling price is defined per unit.
- **Tax:** VAT is configuration per product (taxable or not, rate editable). Rates are not hard-coded. `Needs APJ confirmation` / accountant confirmation for which products are taxable.

## Rules

- `min_stock` and `max_stock` live on the product master and are the baseline for the Defecta (owned by `purchase`): at or below `min_stock` means reorder, above `max_stock` means do not.
- `min_stock` and `max_stock` are **entered on the product master form** (masterdata), not on the Defecta. Decided by the developer: both must be entered and stored in the **smallest unit** of the product (the form shows the unit name next to the field and accepts no other unit). Also decided (2026-11-25, developer accepted the recommendation): both are optional (empty means the product is not part of the Defecta); `max_stock` must be greater than or equal to `min_stock`; version 1 has one value per product (a per-store value comes with multi-pharmacy).
- Product master is distinct from the **Product List** screen, which is a read-only join of master data and stock (a query joining `masterdata_products` with the stock tables of `inventory`).
- Deactivating a product never deletes it (history must stay readable). In the UI this is the status **Dijual** / **Tidak dijual** (`is_sold`): a product that is not sold is hidden from the POS and stays readable everywhere else.
- **APJ details on printed documents.** Documents that print the APJ (SP, drug label, receipt) take a snapshot of the APJ name, SIPA, and STRA when they are confirmed, so changing the APJ never rewrites an old document (ADR-0010). The snapshot is built by `purchase` and `pharmacy`, not here. Which documents must print them is `Needs APJ confirmation`.

## Product master detail

Reference: the HTML review prototype of 2026-12-01 (kept outside the repository). Status of everything in this section: **reference from the prototype, not final**. Decided by the developer on 2026-12-01 (accepted the recommendations): SKU is required and unique; one status flag `is_sold`; one barcode per product in version 1; HET and the reference cost live on the product, per smallest unit; NIE, indication, active ingredient, and category are optional.

### Fields

| Field (UI label) | Column | Rule |
|---|---|---|
| Tipe produk | `product_type` | `drug`, `medical_device`, `general_goods`. `service` (Jasa) is deferred |
| Nama produk | `name` | Required |
| SKU (kode produk) | `code` | Required, unique across the installation, normalised by trim and uppercase. The create form generates `<PREFIX>-<BODY>` from the type and name (see "SKU generation" below); the edit form has no generator |
| Nama pabrik | `manufacturer` | Optional text |
| Barcode | `barcode` | One per product in version 1, optional, unique when present. A barcode per unit is deferred |
| Pajak | `taxable` + tax rule | VAT per product, rate from `masterdata_tax_rules`. `Needs APJ confirmation` and accountant confirmation for which products are taxable |
| Lacak per batch | `tracks_batch` | Batch number and expiry are then required when receiving goods |
| Satuan terkecil (utama) | first row of `masterdata_product_units`, factor 1 | Stock and cost are stored in this unit. It is **locked once the product has any stock movement** (checked by the `masterdata_product_has_stock_movements` function, which reads `inventory_stock_movements.product_id`; allowed by ADR-0001) |
| Satuan bertingkat | rows of `masterdata_product_units`: `unit_name`, `conversion_factor`, `selling_price_amount` | Factor is a whole number ≥ 2 counted in the smallest unit, strictly increasing from smaller to larger units; unit names are unique per product; `selling_price_amount` is the default selling price per unit and is never negative. Price tiers (membership, minimum quantity) are deferred and get their own table referencing this one |
| Referensi harga pokok | `reference_cost_amount` | `numeric(18,2)` per smallest unit. A default cost that helps set the selling price. It is **not** used for profit: cost of goods sold always comes from the batch cost (`batch_unit_cost`) |
| HET (harga eceran tertinggi) | `het_amount` | `numeric(18,2)` per smallest unit, optional, only for `drug` and `medical_device`. The selling price of **every** unit must not exceed `het_amount × conversion_factor` (not only the smallest unit); checked whenever the HET or a unit price changes. `Needs APJ confirmation` whether HET is per smallest unit or per pack |
| Stok minimal / maksimal | `min_stock` / `max_stock` | See the rules above (smallest unit, optional, max ≥ min) |
| Periode pembelian | `buy_period_days` | Whole days, 0 means the default of 30. **Proposal, not decided:** it only feeds the target stock shown in the analysis screens and is not part of the Defecta formula in version 1 |
| Zat aktif | `active_ingredient` | Optional text |
| Bentuk dan kekuatan sediaan | `dosage_form` | Optional text, for example `Tablet 500 mg` |
| Kategori | `category` | Optional free text |
| Rak penyimpanan | `rack` | Informational only |
| Status penjualan | `is_sold` | Default true |
| Memerlukan resep | `requires_prescription` | Always true when `drug_class` is `prescription`, `oot`, `psychotropic`, `narcotic`, or `precursor`; optional for the other classes |
| Golongan obat | `drug_class` | Decides the SP type. `Needs APJ confirmation` |
| NIE (nomor izin edar) | `registration_number` | Optional text |
| Indikasi, Catatan lainnya | `indication`, `notes` | Optional text |
| Tanggal input | `created_at` | Shown in the list |

Every change to a product is written to the audit log and shown in the form's history (ADR-0010). A unit price change is recorded per unit as `unit name` + `from → to`, so the history shows which price moved.

Decided by the developer on 2026-12-02: `category` (Kategori) is optional free text, replacing the earlier fixed-list assumption.

### SKU generation

The create form offers "Buatkan SKU". The code is `<PREFIX>-<BODY>`:

1. `PREFIX` by `product_type`: `OB` for `drug`, `AK` for `medical_device`, `UM` for `general_goods`. The deferred `service` type has no prefix and is disabled in the form.
2. `BODY` comes from `name`: uppercase and strip diacritics. Any character that is not `A-Z` or `0-9` is a separator, except a `.` or `,` between two digits, which is removed (`1.000` → `1000`, `0,5` → `05`). Split where letters meet digits (`500mg` → `500`, `MG`). Each letter token keeps its first three letters (shorter tokens stay whole), but only the first four letter tokens are used. Every digit token is kept whole and all digit tokens are used. Tokens stay in their original order and are concatenated without a separator. If there are no letter or digit tokens, no code is generated and the button does nothing.
3. A collision appends `-2`, `-3`, … (smallest free suffix ≥ 2). Used codes are found with `ListProducts` where `search` is the base code; follow `nextCursor` until exhausted and keep only codes equal to the base or `base-N`. `ListProducts` search matches the SKU (`p.code ILIKE`), so this is reliable. The backend remains the last line of defence: `PRODUCT_CODE_TAKEN` is shown under the SKU field and the generator then proposes the next free suffix.
4. On the create form the code fills automatically once when the name field loses focus while SKU is still empty; "Buatkan SKU" regenerates on demand. A SKU typed by the user is never overwritten, and changing the name or type never changes a filled SKU. The edit form has no generator: renaming must not silently change a code printed on receipts. SKU stays editable as plain text.

Decided by the developer on 2026-12-02 (after testing the reference system syf01): this name-based SKU rule replaces the earlier `OBT-0001` / `ALK-0001` / `UMM-0001` "next free number" proposal. Examples: `AK-ZIGTEL10MG`, `OB-PAR500MG`, `OB-VITC1000MG`, `OB-AMOTRIFOR500MG`, `OB-DEX05MG`, `UM-MAS`.

### Who created and last changed a row

All five masterdata tables (`masterdata_companies`, `masterdata_contacts`, `masterdata_tax_rules`, `masterdata_products`, `masterdata_product_units`) carry `created_by` and `updated_by`: nullable `uuid` foreign keys to `identity_users(id)` `ON DELETE RESTRICT`, with no index (ADR-0010). `NULL` means a system action, the company seed, or a row written before the columns existed. Users are deactivated, not deleted, so the reference stays valid.

- A service sets both from the authenticated session on insert (`created_by = updated_by`) and only `updated_by` on update, inside the same transaction as the audit event. Client input never chooses them.
- Detail and list screens read them from the row and show "Dibuat oleh" / "Diubah oleh". The store joins `identity_users` to fetch `display_name` in the same query, so the API returns them as `{id, displayName}` or leaves them absent when NULL. Product unit rows carry the columns for attribution, but the API exposes only the product's two actors.
- This is the **latest** actor only. The full history still comes from `identity_audit_log`; nothing is reconstructed from these columns. Deactivating a product or contact is an `update` action with `isSold`/`isActive` set to false, and also updates `updated_by`.

### Screens

The routes live in `apps/web/src/features/masterdata/routes.tsx` and join the app route tree. The sidebar group **Master Data** is derived from them and filtered by permission (`buildMenu` + `filterMenu`); a direct URL without the `.read` permission shows the existing "Tidak punya akses" page. The tax-rule screens are built in Phase 1.5; the other routes still show the shared `PlaceholderPage` until their step of the phase.

| Screen | Route | Permission | Notes |
|---|---|---|---|
| Produk (list) | `/masterdata/products` | `masterdata.product.read` | Menu entry. Product master, not the Product List of Phase 3. |
| Produk baru | `/masterdata/products/new` | `masterdata.product.write` | SKU generator runs only here. |
| Detail produk | `/masterdata/products/:productId` | `masterdata.product.read` | Read-only record with history. |
| Ubah produk | `/masterdata/products/:productId/edit` | `masterdata.product.write` | No SKU generator; SKU stays editable text. |
| Kontak (list) | `/masterdata/contacts` | `masterdata.contact.read` | Menu entry. |
| Kontak baru | `/masterdata/contacts/new` | `masterdata.contact.write` | Roles: supplier and/or customer, PBF only for a supplier. |
| Detail kontak | `/masterdata/contacts/:contactId` | `masterdata.contact.read` | Read-only record with history. |
| Ubah kontak | `/masterdata/contacts/:contactId/edit` | `masterdata.contact.write` | Deactivate, never delete. |
| Aturan pajak (list) | `/masterdata/tax-rules` | `masterdata.tax.read` | Menu entry; label "Aturan pajak". |
| Aturan pajak baru | `/masterdata/tax-rules/new` | `masterdata.tax.write` | No tax rule is seeded. |
| Detail aturan pajak | `/masterdata/tax-rules/:taxRuleId` | `masterdata.tax.read` | Read-only record with history. |
| Ubah aturan pajak | `/masterdata/tax-rules/:taxRuleId/edit` | `masterdata.tax.write` | Full replace. |
| Perusahaan / Apotek | `/masterdata/companies` | `masterdata.company.read` | Menu entry; redirects to the detail of `companyId` from the session. No company list endpoint in version 1. |
| Detail perusahaan | `/masterdata/companies/:companyId` | `masterdata.company.read` | The one pharmacy: name, SIA, APJ, SIPA, STRA, address, phone, email, history. |
| Ubah perusahaan | `/masterdata/companies/:companyId/edit` | `masterdata.company.write` | No branch creation; `parentId` is not editable. |

- **List (Master produk):** server search by name, code, barcode, manufacturer, or active ingredient; server filters for type, drug class, and status; columns: name, SKU, barcode, manufacturer, smallest unit, all units (largest factor first, joined with ` > `), reference cost, HET, main selling price (the factor-1 unit), rack, min stock, status, drug class, created date; CSV export of the loaded rows and print. Status is the badge "Dijual" / "Tidak dijual" from `isSold`, and the actor column shows `updatedBy.displayName` (or "Sistem" when absent). Bulk change and bulk add by CSV import are deferred (Phase 8).
- **Form:** four sections in this order: basic information (type, name, manufacturer, SKU with generator, barcode, tax, batch tracking, smallest unit, tiered units with price), product price (reference cost, HET, optional margin view per unit computed from the reference cost), purchase rules (min, max, purchase period), additional information (active ingredient, form and strength, category, rack, sales status, prescription requirement, drug class, NIE, indication, notes).
- Prices are decimal strings. HET is shown only for Obat and Alat kesehatan and every unit price must stay at or below HET × its conversion factor, with the error next to the offending unit row. The margin view is labelled "Pratinjau, tidak disimpan": amount and percent come from the reference cost with BigInt integer cents, the percent is rounded to one decimal at display, a zero selling price shows "-", and the result is never sent to the API. Min/max are entered only in the smallest unit, whose name is shown next to both fields; `buy_period_days = 0` means 30 days and the Defecta does not use it yet. Price tiers, online price and catalogue, and sales commission are shown disabled with a note (deferred).
- The form disables fields the user has no `masterdata.product.write` permission for and shows no save button. `PRODUCT_CODE_TAKEN` is shown under the SKU field as "SKU sudah dipakai produk lain.", after which the generator proposes the next free suffix. Unit-name, factor, and price errors are shown next to the offending unit row; `SMALLEST_UNIT_LOCKED` disables the smallest unit name with an explanation. A controlled `drug_class` forces `requiresPrescription` on and disables it; a drug without a class is rejected. Kategori is free text. The create, edit, and read-only detail screens use this form; detail and edit show "Dibuat oleh" / "Diubah oleh" and the `product` history.
- Deferred and shown as such in the form: alternative selling prices (price tiers), online selling price and catalogue, sales commission.
- **Aturan pajak (list):** `ListTaxRules` is unpaged, so name search and the active/inactive filter run on the loaded rows; CSV export covers those rows, and print uses the shared button. An empty list says how to create the first rule, because none is seeded. The form edits the name, a decimal-string rate from 0 to 100 with a dot as the decimal separator, and the active switch; `TAX_RULE_NAME_TAKEN` is shown next to the name field. Detail and edit pages show the `tax_rule` history and "Dibuat oleh" / "Diubah oleh". A rule is deactivated, never deleted.
- **Kontak (list):** server search and server supplier/customer filters; the PBF filter runs on the loaded rows and says so next to the checkbox (web decision 4). CSV export covers the loaded rows, and print uses the shared button. The form requires at least one of `isSupplier` / `isCustomer` and allows `isPbf` only for a supplier, both with Indonesian field messages; detail and edit pages show the `contact` history and "Dibuat oleh" / "Diubah oleh". A contact is deactivated, never deleted.
- **Perusahaan / Apotek:** the menu route `/masterdata/companies` redirects to the detail of `companyId` from the session, because version 1 has no company list endpoint. The detail shows name, SIA, APJ name, SIPA, STRA, address, phone, email, status, the two actors, and the `company` history. The edit form changes those fields (no `parentId`: branch creation is deferred) and shows `LICENCE_NUMBER_TAKEN` next to the SIA field. A later change to SIA or APJ data does not rewrite a confirmed document, which snapshots them (ADR-0010).

## Default company id

Decided by the developer on 2026-12-01 (accepted the recommendation).

- **Value:** `0193b7a0-0000-7000-8000-000000000002`, in the same shape as the seeded Administrator group id (`...000000000001`). It never changes once any environment uses it.
- **One place in Go:** `DefaultCompanyID` in `internal/platform/ids`. `platform` may not import business modules, and every module may import `platform`, so identity, masterdata, and `cmd/createadmin` all use it without breaking the module boundaries (ADR-0001).
- **Kept in step with SQL:** the seed in the masterdata migration uses the same literal. An integration test asserts that the seeded `masterdata_companies` row has exactly `DefaultCompanyID`, so the two cannot drift.
- **Migration order (masterdata migration):** (1) create `masterdata_companies`; (2) seed the default company with invented placeholders for the name, licence number (SIA), and APJ, never real data (the real values are entered through the company screen); (3) insert a company row for every `company_id` that already appears in `identity_users` or `identity_audit_log` and has no row yet, because environments set up before this module used random ids (`source/learn.md` told people to use `uuidgen`); (4) only then add the foreign keys from `identity_users.company_id` and `identity_audit_log.company_id`. The audit log is append-only: its rows are never updated to fit the default.
- **`cmd/createadmin`:** `-company` is optional and defaults to `DefaultCompanyID`, which the migration seeds. The command checks that the company row exists and fails with a clear message when it does not; it is only needed for a branch (cabang) company.
- **Not configuration:** the id is not read from `.env`, so two environments can never disagree and a typo cannot split the data. A branch (cabang) is a child company with its own id; the default only names the first pharmacy (ADR-0001).

## Public interface

`GetProduct`, `ListProducts`, `GetUnitConversion`, `GetContact`, `GetCompany`, `GetTaxRule`. Other modules import only `internal/masterdata` and use these methods; the types are aliases in `module.go`, so a caller never imports this module's `domain/`, `app/`, `httpapi/`, or `store/`. Its handlers read the session through identity's exported `SessionFromContext` and write history through identity's `RecordAuditTx` inside their transaction (`cmd/server/audit.go` adapts the event type).

The cross-module contract for the smallest-unit lock is documented under "Satuan terkecil (utama)" above: `masterdata_product_has_stock_movements` reads `inventory_stock_movements.product_id` once inventory exists.

## Endpoints

All are under `/api/v1/masterdata/` and are guarded from the OpenAPI `x-permission`; there is no DELETE (records are deactivated).

| Endpoint | Operation | Permission |
|---|---|---|
| `GET /products` | `ListProducts` | `masterdata.product.read` |
| `POST /products` | `CreateProduct` | `masterdata.product.write` |
| `GET /products/{productId}` | `GetProduct` | `masterdata.product.read` |
| `PUT /products/{productId}` | `UpdateProduct` | `masterdata.product.write` |
| `GET /contacts` | `ListContacts` | `masterdata.contact.read` |
| `POST /contacts` | `CreateContact` | `masterdata.contact.write` |
| `GET /contacts/{contactId}` | `GetContact` | `masterdata.contact.read` |
| `PUT /contacts/{contactId}` | `UpdateContact` | `masterdata.contact.write` |
| `GET /tax-rules` | `ListTaxRules` | `masterdata.tax.read` |
| `POST /tax-rules` | `CreateTaxRule` | `masterdata.tax.write` |
| `GET /tax-rules/{taxRuleId}` | `GetTaxRule` | `masterdata.tax.read` |
| `PUT /tax-rules/{taxRuleId}` | `UpdateTaxRule` | `masterdata.tax.write` |
| `GET /companies/{companyId}` | `GetCompany` | `masterdata.company.read` |
| `PUT /companies/{companyId}` | `UpdateCompany` | `masterdata.company.write` |

The handler takes `created_by`/`updated_by` from the signed-in session, never from the request body. Products and contacts are keyset-paginated (`code`, and `(lower(name), id)` respectively); tax rules are unpaged because the set is small.

## Permissions

`masterdata.product.read|write`, `masterdata.contact.read|write`, `masterdata.company.read|write`, `masterdata.tax.read|write`. All eight are granted to the built-in Administrator group by `20261201125000_identity_grant_masterdata_permissions.sql`; a permission declared in the spec but not granted is a failing integration test.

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
| `UNIT_FACTOR_INVALID` | 422 | A conversion factor is below 1 or two units share one. |
| `UNIT_NAME_DUPLICATE` | 422 | Two units of one product share a name (case-insensitively); `details` names the unit. |
| `PRICE_EXCEEDS_HET` | 422 | A unit's selling price is above HET times its conversion factor; `details` names the unit. |
| `SMALLEST_UNIT_LOCKED` | 409 | The product already has stock movements, so its smallest unit cannot change. |
| `VALIDATION_FAILED` | 422 | A field rule failed; `details` names the field. |

## Deferred

Multi-company management UI (company picker, branch tree, consolidated reports), price tiers (membership, minimum quantity), bundles, product type `service`, barcode per unit and several barcodes per product, bulk product change and bulk add by CSV import, online catalogue, sales commission.
