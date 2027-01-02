# Changelog

All notable changes to apotekerza, newest first. The layout and the rules are in `docs/conventions/versioning.md`, section 4.

## [Unreleased]

### Added

- "Penjualan > Kasir": a cash sale with product search, unit and quantity, stock shown before paying, change, and an invoice number. Stock leaves earliest expiry first and the journals are posted. Prescription and controlled drugs cannot be sold yet. No PPN is charged (non-PKP) (#53).
- "Penjualan > Daftar penjualan" and the sale detail, with CSV export and print (#53).
- Goods receipts and sales now record what was done about PPN, ready for a later PKP pharmacy (ADR-0012) (#53).
- The accounting ledger, without screens yet: a chart of accounts for each pharmacy, balanced journals that cannot be edited or deleted, and reversing journals for corrections (#46).
- The stock book, without screens yet: stock per batch and expiry date, selling the earliest expiry first, a cost per batch, and a journal for every receipt and sale of stock (#48).
- A "Pengaturan" menu with "Perusahaan" and the general settings, with "Peringatan Kadaluarsa": whether near-expiry stock is refused or only warned about, at receipt and at sale.
- "Pembelian > Penerimaan barang": receiving goods from a supplier, laid out like the supplier's invoice, with batch and expiry date, price, discounts, PPN, other costs, cashback, cash or credit with a term, and the warehouse. Stock and the journal are recorded when it is saved (#50).
- Cancelling a goods receipt, with a required reason: reversing stock movements and a reversing journal, dated the day of the cancellation. Refused when any of its stock has been used. A new permission, `purchase.receipt.cancel`, held by Administrator (#52).
- A default tax rule for new products, in the general settings.
- A new receipt or product that is not saved is kept as a draft in the browser.

### Changed

- "Memerlukan resep" can be switched off for any drug class; the change is in the product's history. A warning marks products that need a prescription, on the form and in the list (#44).
- The product form shows the tax rule with the identity of the product, and the units and selling prices higher up.

### Fixed

- Goods receipt: a fast Enter in the product search could add the product of the previous search; the draft prompt no longer discards on Enter; a resumed draft is dated today again; the confirmation lists the products and the date.
- Goods receipt: the warehouse is recorded, an expired batch is refused also on an earlier date, dates older than a year are refused, and a very small invoice discount no longer fails.
- Saving the general settings can no longer erase the default tax rule.

### Migrations

The last migration is `20270102111000_pos_grant_sale_read_permission.sql`.

- `20261230230000_masterdata_allow_prescription_off.sql`
- `20261231090000_masterdata_add_settings.sql`
- `20261231091000_masterdata_grant_setting_permissions.sql`
- `20261231100000_finance_add_accounts.sql`
- `20261231110000_finance_add_journals.sql`
- `20261231120000_inventory_add_stock.sql`
- `20270101090000_purchase_add_goods_receipts.sql`
- `20270101091000_purchase_grant_receipt_permissions.sql`
- `20270101100000_purchase_add_receipt_line_prices.sql`
- `20270101110000_purchase_add_receipt_terms.sql`
- `20270101120000_inventory_add_receipt_reversal.sql`
- `20270101130000_purchase_add_receipt_cancellation.sql`
- `20270101140000_purchase_grant_receipt_cancel_permission.sql`
- `20270102090000_pos_add_sales.sql`
- `20270102100000_purchase_add_tax_snapshots.sql`
- `20270102101000_pos_add_tax_snapshots.sql`
- `20270102110000_pos_grant_sale_permissions.sql`
- `20270102111000_pos_grant_sale_read_permission.sql`

## [0.1.0] - 2026-12-30

Phase 0 (platform) and Phase 1 (identity and master data), both complete. The numbers are pull requests.

### Added

- Project skeleton: Go backend, OpenAPI contract, Docker Compose with Caddy, and a health probe (#1).
- Quality gates and module boundary lint (#1, #3).
- Shared building blocks: money, ids, clock, pagination, and API errors (#2).
- Sign in and out with cookie sessions, users, access groups, permissions, and an audit log; the first Administrator is created with `createadmin` (#4, #5, #6).
- Web app with login, the app shell, and permission-filtered menus (#9, #10).
- Change your own password, and reset another user's password (#12).
- Screens for users and access groups, with the history of every change (#14).
- Master data: products with tiered units, contacts, tax rules, and the company, with who created and changed each record (#18, #23).
- Design system with Inter, the interface colours, a light sidebar, a top bar with an account menu, compact lists with filters, column choice, and pages of 10 to 200 rows (#22, #25, #26).
- Product categories and units as masters; a product can have several categories (#29).
- A row menu on the product list: history, and deactivate or activate (#30).
- Warehouses and racks as masters, a rack choice on the product, and a rack filter on the product list (#31, #32).
- The product list sorts by name, selling price, or reference cost, and filters by a range of either price (#37).
- One version for the whole system, from a git tag: the health probe and the sidebar footer show it, `make release-check` guards a release, and production builds only from a final tag (#34, #36).

### Changed

- The home screen is called "Dashboard" (#21).
- The product form is grouped into identity, units and prices, purchasing and stock, and detail, with the history at the side on a wide window (#30).

### Fixed

- CSV export writes numbers as numbers (#11).
- Permission and group membership changes are recorded in the audit log (#13).
- A failed password change is no longer shown as a success, and quantities and tax rates are shown the Indonesian way (#26).
- `main` builds again: the warehouse and rack files missing from #31 (#32).

### Breaking changes

- API paths and permission names use short module codes: `identity` became `id` and `masterdata` became `ms` (for example `/api/v1/ms/products`, `ms.product.read`). A client or a custom access group must use the new names; the migration renames the stored permissions (#29).
- A product's free-text category and unit name are replaced by the category and unit masters; the API takes their ids (#29).
- A product's free-text rack is replaced by `rackId` from the rack master (#31, #32).

### Migrations

The last migration is `20261205100000_masterdata_add_warehouses_and_racks.sql`. Migrations only go forward; take a backup before upgrading an installation with real data.

- `20261126120000_identity_create_tables.sql`
- `20261126121000_identity_seed_administrator.sql`
- `20261127100000_identity_seed_endpoint_permissions.sql`
- `20261201120000_masterdata_create_companies.sql`
- `20261201121000_masterdata_create_contacts_tax_rules.sql`
- `20261201122000_masterdata_create_products.sql`
- `20261201123000_masterdata_create_product_units.sql`
- `20261201124000_identity_add_created_by_updated_by.sql`
- `20261201125000_identity_grant_masterdata_permissions.sql`
- `20261203090000_platform_rename_table_prefixes.sql`
- `20261203100000_masterdata_add_product_categories_and_units.sql`
- `20261205100000_masterdata_add_warehouses_and_racks.sql`
