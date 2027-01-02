# 0012. PPN for a non-PKP and a PKP pharmacy

- **Status:** Accepted
- **Date:** 2027-01-02

## Context

A pharmacy starts as non-PKP or PKP and may move from the first to the second. Suppliers (PBF) charge PPN either way. Goods receipts, stock batches, and journals are append-only, so nothing recorded before the move may be changed. The tax treatment described here is an assumption: it `Needs APJ confirmation` and an accountant.

## Decision

We support both, decided per document by its date, and we copy the treatment onto the document so a later change of settings never changes it.

- **Settings:** `is_pkp` with `pkp_effective_date`; a document is PKP only when its date is on or after that date. `sales_tax_mode` is `inclusive` or `exclusive` for a PKP; a non-PKP charges no PPN. Default rates are tax rules (`ms_tax_rules`), one for purchases and one for sales, so a rate lives in one place.
- **Products:** purchases and sales each have a treatment: `default`, `rule`, or `exempt`.
- **Purchases:** non-PKP, the PPN is part of the stock cost (`capitalised`). PKP with the supplier's tax invoice recorded, the PPN is `credited`: it is debited to PPN Masukan and is not part of the cost.
- **Sales:** non-PKP, the whole price is revenue. PKP, PPN is taken from inside the price or added to it, and is credited to PPN Keluaran.
- **Snapshots:** every purchase and sale line keeps its rate, PPN, and cost; a sale line also keeps whether the price included PPN.

Rates are the effective percentage of the price, and each line is rounded to 2 decimals (half up).

## Consequences

- Turning PKP on changes only new documents. Cancelling an older document reverses its original journal lines, so it stays correct.
- Stock received before the move keeps PPN in its cost. Whether any of it can be claimed is for the accountant.
- Products without a tax rule become `exempt` and must be reviewed before PKP is turned on.
- The PKP setting stays hidden until both purchases and sales handle it.
- Not covered: losing PKP status, and the tax office's export (Coretax, e-Faktur) with its separate tax base.

## Alternatives considered

- **Non-PKP only:** simplest, but the move would then need new columns on posted rows, which can never be filled.
- **One tax rule for both directions:** purchase and sales treatment can differ, for example an exempt sale of a taxed purchase.
- **A separate default rate setting:** a second place for the same number.
- **Reading the current setting when reporting:** changing the setting would change past figures.

## Change log

- 2027-01-02: decided by the developer.
