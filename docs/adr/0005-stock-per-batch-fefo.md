# 0005. Stock per batch, FEFO allocation, cost per batch

- **Status:** Accepted
- **Date:** 2026-11-24

## Context

A pharmacy must know the expiry of what it sells and must sell the earliest-expiring stock first. FEFO is an allocation rule, not a valuation method, so costing must be decided separately.

## Decision

Stock is tracked per batch (batch number + expiry date). Leaving stock is allocated automatically by FEFO (earliest expiry first); a cashier cannot choose a batch unless they hold `pos.sale.override_batch`, and the override reason is recorded. A batch can still be sold on its expiry date and is expired from the next day in Asia/Jakarta (`Needs APJ confirmation`). Expired batches cannot be sold or received, and a near-expiry warning threshold is configurable. Stock is stored in the smallest unit.

Cost is taken **per batch**. A receipt line states its total value; the batch keeps a unit cost with 6 decimals, and every movement records its own value with 2 decimals. An issue is worth quantity × unit cost, rounded, never more than what is left of the batch's value, and the issue that empties a batch takes all that is left. Cost of goods sold and inventory value are sums of those movement values, so the stock book and the ledger agree to the cent.

`tracks_batch` is a product attribute. For a product without it, each receipt creates its own **implicit batch** with no number and no expiry date; implicit batches leave oldest first.

## Consequences

- No averaging calculation to maintain. Purchase price differences are preserved per batch.
- A product without batch tracking has several hidden batches, one per receipt, so one sale line can use more than one of them.
- Corrections of a purchase price after receipt need a correction document. Extra purchase costs are allocated to batches at receipt.
- Reports (stock card, expiry, defecta) read the stock book directly.

## Alternatives considered

- **Moving average per product:** simpler to describe, but loses the actual cost of each batch and adds an averaging step.
- **Stock per product only:** cannot support expiry handling.
- **One implicit batch per product:** it cannot hold two purchase prices without averaging them.
- **Unit cost with 2 decimals:** simpler, but 30 tablets bought for 10.000,00 would be worth 9.999,90, and the difference would stay in the inventory account.

## Change log

- 2026-12-31: decided by the developer in Prompt 2.2: unit cost with 6 decimals and a stored value per movement; one implicit batch per receipt instead of one per product (which contradicted cost per batch); a batch is sellable on its expiry date.
