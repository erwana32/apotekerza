# Glossary

Indonesian pharmacy and accounting terms mapped to English identifiers in code. Always look a term up here before naming anything. The Indonesian term stays in the UI, printed documents, and reports. Definitions marked *assumption* come from general knowledge of Indonesian pharmacy practice and `Need APJ confirmation`.

## Organisation and roles

| Indonesian | English / identifier | Meaning |
|---|---|---|
| Apotek / Cabang | `company` (table `ms_companies`, column `company_id`, optional `parent_id`) | One pharmacy (one licence, one APJ). A branch (cabang) is a child company |
| Gudang | `warehouse` (table `ms_warehouses`; `head_name` = kepala gudang, `is_default`) | A storage warehouse of a company. Exactly one default per company, seeded as "Gudang Utama" (decided 2026-12-02). Stock per warehouse is a separate, undecided question |
| Perusahaan induk / badan usaha | parent `company` | Legal entity that owns several pharmacies; the parent of their company rows |
| APJ (Apoteker Penanggung Jawab) | `pharmacist_in_charge` | Pharmacist legally responsible for the pharmacy (company) |
| SIA (Surat Izin Apotek) | `licence_number` | Operating licence of the pharmacy (company) |
| SIPA (Surat Izin Praktik Apoteker) | `pharmacist_sipa_number` | Practice licence of the APJ; kept on the company row in version 1 |
| STRA (Surat Tanda Registrasi Apoteker) | `pharmacist_stra_number` | Registration certificate of the APJ; kept on the company row in version 1 |
| TTK (Tenaga Teknis Kefarmasian) | `pharmacy_technician` | Pharmacy technician (assistant) |
| Kasir | `cashier` | Person operating the POS |
| Pemilik | `owner` | Business owner |
| Administrator | `administrator` | System administrator, full access in version 1 |
| Grup akses | `access_group` | A named set of permissions assigned to users |
| PBF (Pedagang Besar Farmasi) | `supplier` with `is_pbf = true` (`ms_contacts`) | Pharmaceutical wholesaler; a contact can be a supplier, a customer, or both, and `is_pbf` is only allowed on a supplier |
| Pasien | `patient` | Owned by module `pharmacy` |
| Dokter | `doctor` | Prescriber, owned by module `pharmacy` |

## Products and stock

| Indonesian | English / identifier | Meaning |
|---|---|---|
| Produk / Obat | `product` | Any sellable item (drug, medical device, general goods) |
| Master produk | `product` in `masterdata` | Product definition (code, name, manufacturer, units and prices, tax, HET, min/max stock; see `docs/modules/masterdata.md`) |
| Daftar Produk | page `ProductListPage` (optional view `v_inventory_product_stock`) | Product master joined with stock, different from the master data screen |
| Golongan obat | `drug_class` | `otc`, `limited_otc`, `prescription`, `oot`, `psychotropic`, `narcotic`, `precursor` (*assumption*) |
| Alat kesehatan (Alkes) | `medical_device` | Product type |
| Barang umum (Umum) | `general_goods` | Non-drug goods such as food and skincare |
| Obat bebas (Biasa) | `otc` | Over-the-counter drug |
| OOT (Obat-Obat Tertentu) | `oot` | Certain regulated drugs (*assumption*) |
| Psikotropika | `psychotropic` | Regulated class |
| Narkotika | `narcotic` | Regulated class |
| Prekursor | `precursor` | Regulated class |
| Batch | `batch` | A received lot of one product |
| Nomor batch | `batch_number` | Lot identifier |
| Batch implisit | implicit batch | The hidden batch, with no number or expiry, that each receipt creates for a product without batch tracking (2026-12-31) |
| ED / Kedaluwarsa | `expiry_date` | Expiry date of a batch |
| FEFO | `fefo` | First Expired, First Out: allocation rule for leaving stock |
| Biaya batch | `batch_unit_cost` | Unit cost of a batch, used for cost of goods sold |
| HPP | `cost_of_goods_sold` | Cost of goods sold |
| Nilai persediaan | `value_amount` | The money value of one stock movement; summed, the value of stock on hand (2026-12-31) |
| HNA | `purchase_price` | Net purchase price from the supplier |
| Harga jual | `selling_price` | Selling price per unit |
| Satuan | `unit` (table `ms_units`) | Unit of measure: a name and an active flag, seeded with a curated starter list; product unit rows refer to it by `unit_id` (2026-12-03) |
| Kategori produk | `product_category` (table `ms_product_categories`, link table `ms_products_categories`) | A name and an active flag; a product has zero to three categories, not seeded (2026-12-03) |
| Satuan bertingkat | `unit_conversion` | Box → strip → tablet with conversion factors |
| Stok minimum / maksimum | `min_stock` / `max_stock` | Reorder baseline on the product: below/at min means reorder, above max means do not |
| Defecta (buku/daftar defecta) | `defecta` | List of products whose stock is low or empty and need re-ordering; shows min/max stock, last supplier, on order, in cart; owned by `purchase` |
| Sedang dipesan | `on_order_quantity` | Quantity ordered on SPs that is not received yet |
| Keranjang (defecta) | `defecta_cart` | Per-user list of products chosen to buy, with supplier and quantity, before saving as a plan |
| Rencana pembelian | `purchase_plan` | Draft created when the cart is saved; later converted into SP(s) |
| Rak | `rack` (table `ms_racks`, product column `rack_id`) | Shelf where a product is stored. A name and an active flag only, with **no relation to a warehouse** (decided 2026-12-03); a product has zero or one rack and pickers show the name as typed. Informational only in version 1 |
| Kode produk (SKU) | `code` | Product code, unique across the installation and normalised by trim and uppercase. Generated as `<PREFIX>-<BODY>` — `OB`/`AK`/`UM` by product type plus the first three letters of up to four letter tokens and all digit tokens of the name; collisions get `-2`, `-3`, … (decided 2026-12-02, full rule in `docs/modules/masterdata.md`) |
| Nama pabrik | `manufacturer` | Manufacturer name on the product |
| Referensi harga pokok | `reference_cost_amount` | Default cost per smallest unit on the product master; helps set the selling price and is never used for profit (profit uses `batch_unit_cost`) |
| HET (Harga Eceran Tertinggi) | `het_amount` | Highest retail price set by the government for a drug or medical device; the selling price must not exceed it (*assumption*, `Needs APJ confirmation`) |
| NIE (Nomor Izin Edar) | `registration_number` | Marketing authorisation number of a drug or device |
| Periode pembelian | `buy_period_days` | Number of days a purchase should cover; 0 means 30. Proposal, used only for the target stock in the analysis screens |
| Dijual / Tidak dijual | `is_sold` | Sales status of a product; a product that is not sold is hidden from the POS and never deleted |
| Zat aktif | `active_ingredient` | Active substance of a drug |
| Bentuk dan kekuatan sediaan | `dosage_form` | Form and strength, for example `Tablet 500 mg` |
| Kartu stok | `stock_card` | Per product/batch movement history |
| Stok opname | `stock_take` | Physical stock count and adjustment |
| Pergerakan stok | `stock_movement` | One append-only stock book entry |

## Purchasing

| Indonesian | English / identifier | Meaning |
|---|---|---|
| SP (Surat Pesanan) | `purchase_order` | Purchase order sent to a supplier |
| Jenis SP | `order_type` | `regular` (Biasa: OTC), `general` (Umum: F&B, skincare, etc.), `precursor`, `oot`, `psychotropic`, `narcotic`, `medical_device` (Alkes) |
| Penerimaan barang | `goods_receipt` | Receipt of goods; batch and expiry are mandatory |
| Faktur PBF | `supplier_invoice` | Invoice from the supplier |
| No. surat jalan / faktur | `supplier_reference` | The supplier's delivery note or invoice number, written on a goods receipt (2027-01-01) |
| Hutang dagang | `accounts_payable` | Amount owed to suppliers |
| Pengaturan | `setting` | A value a company chooses that changes how the system works or prints (ADR-0011) |
| Retur | `return` | Return of goods to the supplier or from a customer |

## Sales and pharmacy service

| Indonesian | English / identifier | Meaning |
|---|---|---|
| Penjualan | `sale` | A POS transaction |
| Sesi kasir | `cashier_session` | One shift of one cashier, opened and closed with cash reconciliation |
| Struk | `receipt` | Printed sale receipt |
| Resep | `prescription` | Doctor's prescription |
| Racikan | `compounding` | Compounded preparation made from several ingredients |
| Embalase | `embalase_fee` | Packaging fee on a sale |
| Jasa / tuslah | `service_fee` | Service (e.g. compounding) fee |
| Etiket | `label` | Drug label printed for the patient |
| Penyerahan obat | `dispensing` | Handing drugs to the patient |
| Buku catat narkotika/psikotropika | `controlled_substance_log` | Log of narcotics/psychotropics movements |
| Void | `void` | Cancellation done as a reversing document, never a deletion |
| Pembatalan | `cancel`, `cancelled` | Taking back a posted document: it is marked `cancelled` and its effects are reversed |
| Jurnal / mutasi pembalik | `reversing_journal`, `reverses_movement_id` | The new row that cancels an earlier one |
| Status dokumen | `status` | `draft`, `confirmed`, `posted`, `cancelled` (ADR-0010) |
| Nomor dokumen | `document_number` | Number assigned by the server when a document leaves `draft` |
| Riwayat | `history` | Per-document log of who did what and when, built on the audit trail |
| Kanal pembayaran | `payment_channel` | Cash, transfer, QRIS, debit, ... (configurable) |
| Pembulatan | `rounding_amount` | Rounding adjustment on a sale |

## Accounting

| Indonesian | English / identifier | Meaning |
|---|---|---|
| Bagan akun | `chart_of_accounts` | List of accounts |
| Akun | `account` (table `account_accounts`; `system_key` = the fixed role code posts to) | One entry of the chart of accounts (2026-12-31) |
| Kas | `cash` | Cash account |
| Persediaan barang dagang | `inventory` | Value of goods on hand |
| PKP (Pengusaha Kena Pajak) | `is_pkp` | A business registered to collect PPN; one that is not is non-PKP |
| PPN Masukan | `input_tax` | VAT paid on purchases; a PKP may claim it back (ADR-0012) |
| PPN Keluaran | `vat_output` | VAT collected on sales |
| Penjualan (akun) | `sales_revenue` | Revenue account |
| Jurnal | `journal_entry` | Balanced set of lines (debit = credit) |
| Buku besar | `general_ledger` | All posted journal lines per account |
| Neraca saldo | `trial_balance` | Balance per account |
| Laba rugi | `income_statement` | Income statement |
| Neraca | `balance_sheet` | Balance sheet |
| Laporan keuangan | `financial_statements` | Set of financial reports |
| PPN | `vat` | Value-added tax, configured per product |
| Jurnal pembalik | `reversing_journal` | Journal that reverses an earlier one |
