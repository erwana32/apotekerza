# Module: masterdata

Shared kernel: contacts, products, tiered units, tax, and the `company` (the pharmacy). The only module every other module may import.

- **Status:** Planned
- **Depends on:** `identity`
- **Table prefix:** `masterdata_` (one schema, ADR-0001)

## Responsibilities

- **Company (apotek):** `masterdata_companies`, one row in version 1 with `parent_id` empty, holding the licence number (SIA) and the APJ name. A branch (cabang) is a child row (`parent_id`); a legal entity owning several pharmacies is their parent row. `company_id` is the only scope column (ADR-0001). The default company is a fixed, documented id (see "Default company id" below); this module's migration creates that row, and tables created earlier (`identity_users`, `identity_audit_log`) get their foreign key to it here.
- **Contacts:** suppliers (including PBF) and customers. Patients and doctors are **not** here: they belong to `pharmacy` (sensitive data).
- **Products:** one definition per sellable item. The full field list, rules, and screens are in "Product master detail" below (decided 2026-12-01 from the review prototype; the prototype is a reference and may still change).
- **Units:** tiered units with conversion factors (box → strip → tablet). Stock is stored in the smallest unit; selling price is defined per unit.
- **Tax:** VAT is configuration per product (taxable or not, rate editable). Rates are not hard-coded. `Needs APJ confirmation` / accountant confirmation for which products are taxable.

## Rules

- `min_stock` and `max_stock` live on the product master and are the baseline for the Defecta (owned by `purchase`): at or below `min_stock` means reorder, above `max_stock` means do not.
- `min_stock` and `max_stock` are **entered on the product master form** (masterdata), not on the Defecta. Decided by the developer: both must be entered and stored in the **smallest unit** of the product (the form shows the unit name next to the field and accepts no other unit). Also decided (2026-11-25, developer accepted the recommendation): both are optional (empty means the product is not part of the Defecta); `max_stock` must be greater than or equal to `min_stock`; version 1 has one value per product (a per-store value comes with multi-pharmacy).
- Product master is distinct from the **Product List** screen, which is a read-only join of master data and stock (a query joining `masterdata_products` with the stock tables of `inventory`).
- Deactivating a product never deletes it (history must stay readable). In the UI this is the status **Dijual** / **Tidak dijual** (`is_sold`): a product that is not sold is hidden from the POS and stays readable everywhere else.

## Product master detail

Reference: the HTML review prototype of 2026-12-01 (kept outside the repository). Status of everything in this section: **reference from the prototype, not final**. Decided by the developer on 2026-12-01 (accepted the recommendations): SKU is required and unique; one status flag `is_sold`; one barcode per product in version 1; HET and the reference cost live on the product, per smallest unit; NIE, indication, active ingredient, and category are optional.

### Fields

| Field (UI label) | Column | Rule |
|---|---|---|
| Tipe produk | `product_type` | `drug`, `medical_device`, `general_goods`. `service` (Jasa) is deferred |
| Nama produk | `name` | Required |
| SKU (kode produk) | `code` | Required, unique per company, case-insensitive. The form can generate one (`OBT-0001`, `ALK-0001`, `UMM-0001`: type prefix + next free number) |
| Nama pabrik | `manufacturer` | Optional text |
| Barcode | `barcode` | One per product in version 1, optional, unique when present. A barcode per unit is deferred |
| Pajak | `taxable` + tax rule | VAT per product, rate from `masterdata_tax_rules`. `Needs APJ confirmation` and accountant confirmation for which products are taxable |
| Lacak per batch | `tracks_batch` | Batch number and expiry are then required when receiving goods |
| Satuan terkecil (utama) | first row of `masterdata_product_units`, factor 1 | Stock and cost are stored in this unit. It is **locked once the product has any stock movement** (checked by reading `inventory_stock_movements`, allowed by ADR-0001) |
| Satuan bertingkat | rows of `masterdata_product_units`: `unit_name`, `conversion_factor`, `selling_price_amount` | Factor is a whole number ≥ 2 counted in the smallest unit, strictly increasing from smaller to larger units; unit names are unique per product; selling price is defined per unit and is never negative |
| Referensi harga pokok | `reference_cost_amount` | `numeric(18,2)` per smallest unit. A default cost that helps set the selling price. It is **not** used for profit: cost of goods sold always comes from the batch cost (`batch_unit_cost`) |
| HET (harga eceran tertinggi) | `het_amount` | `numeric(18,2)` per smallest unit, optional, only for `drug` and `medical_device`. The selling price of the smallest unit must not exceed it. `Needs APJ confirmation` |
| Stok minimal / maksimal | `min_stock` / `max_stock` | See the rules above (smallest unit, optional, max ≥ min) |
| Periode pembelian | `buy_period_days` | Whole days, 0 means the default of 30. **Proposal, not decided:** it only feeds the target stock shown in the analysis screens and is not part of the Defecta formula in version 1 |
| Zat aktif | `active_ingredient` | Optional text |
| Bentuk dan kekuatan sediaan | `dosage_form` | Optional text, for example `Tablet 500 mg` |
| Kategori | `category` | Optional text from a fixed list in version 1 |
| Rak penyimpanan | `rack` | Informational only |
| Status penjualan | `is_sold` | Default true |
| Memerlukan resep | `requires_prescription` | Always true when `drug_class` is `prescription`, `oot`, `psychotropic`, `narcotic`, or `precursor`; optional for the other classes |
| Golongan obat | `drug_class` | Decides the SP type. `Needs APJ confirmation` |
| NIE (nomor izin edar) | `registration_number` | Optional text |
| Indikasi, Catatan lainnya | `indication`, `notes` | Optional text |
| Tanggal input | `created_at` | Shown in the list |

Every change to a product is written to the audit log and shown in the form's history (ADR-0010).

### Screens

- **List (Master produk):** search by name, code, barcode, manufacturer, or active ingredient; filters for type, drug class, and status; columns: name, SKU, barcode, manufacturer, smallest unit, all units, reference cost, HET, main selling price, rack, min stock, status, drug class, created date; CSV export and print. Bulk change and bulk add by CSV import are deferred (Phase 8).
- **Form:** four sections in this order: basic information (type, name, manufacturer, SKU with generator, barcode, tax, batch tracking, smallest unit, tiered units with price), product price (reference cost, HET, optional margin view per unit computed from the reference cost), purchase rules (min, max, purchase period), additional information (active ingredient, form and strength, category, rack, sales status, prescription requirement, drug class, NIE, indication, notes).
- The form disables fields the user has no `masterdata.product.write` permission for and shows no save button.
- Deferred and shown as such in the form: alternative selling prices (price tiers), online selling price and catalogue, sales commission.

## Default company id

Decided by the developer on 2026-12-01 (accepted the recommendation).

- **Value:** `0193b7a0-0000-7000-8000-000000000002`, in the same shape as the seeded Administrator group id (`...000000000001`). It never changes once any environment uses it.
- **One place in Go:** `DefaultCompanyID` in `internal/platform/ids`. `platform` may not import business modules, and every module may import `platform`, so identity, masterdata, and `cmd/createadmin` all use it without breaking the module boundaries (ADR-0001).
- **Kept in step with SQL:** the seed in the masterdata migration uses the same literal. An integration test asserts that the seeded `masterdata_companies` row has exactly `DefaultCompanyID`, so the two cannot drift.
- **Migration order (masterdata migration):** (1) create `masterdata_companies`; (2) seed the default company with invented placeholders for the name, licence number (SIA), and APJ, never real data (the real values are entered through the company screen); (3) insert a company row for every `company_id` that already appears in `identity_users` or `identity_audit_log` and has no row yet, because environments set up before this module used random ids (`source/learn.md` told people to use `uuidgen`); (4) only then add the foreign keys from `identity_users.company_id` and `identity_audit_log.company_id`. The audit log is append-only: its rows are never updated to fit the default.
- **`cmd/createadmin`:** `-company` becomes optional and defaults to `DefaultCompanyID`. The command fails with a clear message when the company row does not exist.
- **Not configuration:** the id is not read from `.env`, so two environments can never disagree and a typo cannot split the data. A branch (cabang) is a child company with its own id; the default only names the first pharmacy (ADR-0001).

## Public interface

`GetProduct`, `ListProducts`, `GetUnitConversion`, `GetContact`, `GetCompany`, `GetTaxRule`.

## Permissions

`masterdata.product.read|write`, `masterdata.contact.read|write`, `masterdata.company.read|write`, `masterdata.tax.read|write`.

## Deferred

Multi-company management UI (company picker, branch tree, consolidated reports), price tiers (membership, minimum quantity), bundles, product type `service`, barcode per unit and several barcodes per product, bulk product change and bulk add by CSV import, online catalogue, sales commission.
