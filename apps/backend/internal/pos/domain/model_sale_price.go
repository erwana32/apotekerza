package domain

import (
	"fmt"

	"github.com/shopspring/decimal"

	"github.com/erwana32/apotekerza/internal/platform/money"
)

// MaxSaleLines bounds one sale, and with it one transaction.
const MaxSaleLines = 100

// amountLimit is the first value that no longer fits numeric(18,2).
var amountLimit = decimal.New(1, 16)

// PriceLine is what is needed to price one line. UnitPrice is the product unit's
// selling price, read by the server.
type PriceLine struct {
	Quantity  money.Quantity
	UnitPrice money.Money
}

// PricedLine is the money of one line: Total is what is paid, Subtotal the
// amount without PPN.
type PricedLine struct {
	Subtotal, Tax, Total money.Money
}

// Pricing is the money of a sale: its lines, their sums, and the cash.
type Pricing struct {
	Lines                []PricedLine
	Subtotal, Tax, Total money.Money
	Tendered, Change     money.Money
}

// PriceSale computes a sale of a non-PKP pharmacy (ADR-0012): no PPN, so a
// line's total is its quantity times its price, rounded to 2 decimals (half up),
// and all of it is subtotal.
func PriceSale(lines []PriceLine) (Pricing, error) {
	if len(lines) == 0 || len(lines) > MaxSaleLines {
		return Pricing{}, ErrValidation("lines", fmt.Sprintf("must have 1 to %d lines", MaxSaleLines))
	}
	sale := Pricing{Lines: make([]PricedLine, len(lines))}
	for i, line := range lines {
		field := func(name string) string { return fmt.Sprintf("lines[%d].%s", i, name) }
		quantity, price := line.Quantity.Decimal, line.UnitPrice.Decimal
		if !quantity.IsPositive() || !quantity.Equal(quantity.Round(money.QuantityScale)) {
			return Pricing{}, ErrValidation(field("quantity"), "must be above zero with at most 4 decimals")
		}
		if !price.IsPositive() || !price.Equal(price.Round(money.MoneyScale)) {
			return Pricing{}, ErrValidation(field("unitPrice"), "the product has no selling price for this unit")
		}
		total := quantity.Mul(price).Round(money.MoneyScale)
		if !total.IsPositive() {
			return Pricing{}, ErrValidation(field("quantity"), "is too small: the line is worth nothing")
		}
		amount := money.Money{Decimal: total}
		sale.Lines[i] = PricedLine{Subtotal: amount, Total: amount}
		sale.Subtotal.Decimal = sale.Subtotal.Add(total)
		sale.Total.Decimal = sale.Total.Add(total)
	}
	if sale.Total.GreaterThanOrEqual(amountLimit) {
		return Pricing{}, ErrValidation("lines", "the total is too large")
	}
	return sale, nil
}

// Paid records the cash received for the sale and the change given back.
func (p Pricing) Paid(tendered money.Money) (Pricing, error) {
	amount := tendered.Decimal
	if amount.IsNegative() || !amount.Equal(amount.Round(money.MoneyScale)) || amount.GreaterThanOrEqual(amountLimit) {
		return Pricing{}, ErrValidation("tenderedAmount", "must be an amount with at most 2 decimals")
	}
	if amount.LessThan(p.Total.Decimal) {
		return Pricing{}, ErrPaymentInsufficient
	}
	p.Tendered = tendered
	p.Change = money.Money{Decimal: amount.Sub(p.Total.Decimal)}
	return p, nil
}
