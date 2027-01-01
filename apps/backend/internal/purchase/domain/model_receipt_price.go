package domain

import (
	"github.com/shopspring/decimal"

	"github.com/erwana32/apotekerza/internal/platform/money"
)

// TaxMode says how the typed prices of a receipt relate to PPN.
type TaxMode string

// The values match the CHECK on purchase_goods_receipts.tax_mode.
const (
	TaxExcluded TaxMode = "excluded"
	TaxIncluded TaxMode = "included"
	TaxNone     TaxMode = "none"
)

// DiscountType says how a line's discount was typed.
type DiscountType string

// The values match the CHECK on purchase_goods_receipt_lines.discount_type.
const (
	DiscountPercent DiscountType = "percent"
	// DiscountAmount is rupiah off the whole line.
	DiscountAmount DiscountType = "amount"
)

var (
	hundred = decimal.NewFromInt(100)
	// maxTaxCorrection is how far the PPN of a receipt may be corrected to match
	// the supplier's rounding. A larger difference is a typing mistake, and a
	// posted receipt cannot be taken back.
	maxTaxCorrection = decimal.NewFromInt(100)
	// amountLimit is the first value that no longer fits numeric(18,2).
	amountLimit = decimal.New(1, 16)
)

// PriceLine is what is needed to price one line.
type PriceLine struct {
	Quantity      money.Quantity
	UnitPrice     money.Money
	DiscountType  DiscountType
	DiscountValue decimal.Decimal
	// TaxRatePercent is the rate of the product's tax rule, zero without one.
	TaxRatePercent decimal.Decimal
}

// PricedLine is the money of one line. Total is what is owed for it, PPN
// included, and becomes the cost of the stock.
type PricedLine struct {
	Gross, Discount, Tax, Total money.Money
	// TaxRatePercent is zero when the line carries no PPN.
	TaxRatePercent decimal.Decimal
}

// Pricing is the money of a receipt: its lines and their sums.
type Pricing struct {
	Lines                       []PricedLine
	Gross, Discount, Tax, Total money.Money
}

// PriceReceipt computes a receipt. Each line is rounded to 2 decimals (half up):
// its gross, its discount, and its PPN. taxCorrection, if given, replaces the
// computed PPN of the receipt; the difference is shared by the taxed lines in
// proportion to their PPN, and what rounding leaves goes to the largest.
func PriceReceipt(mode TaxMode, lines []PriceLine, taxCorrection *money.Money) (Pricing, error) {
	switch mode {
	case TaxExcluded, TaxIncluded, TaxNone:
	default:
		return Pricing{}, ErrValidation("taxMode", "must be excluded, included, or none")
	}

	priced := make([]PricedLine, len(lines))
	for i, line := range lines {
		result, err := priceLine(i, mode, line)
		if err != nil {
			return Pricing{}, err
		}
		priced[i] = result
	}
	if taxCorrection != nil {
		if err := correctTax(mode, priced, taxCorrection.Decimal); err != nil {
			return Pricing{}, err
		}
	}

	sum := Pricing{Lines: priced}
	for _, line := range priced {
		sum.Gross.Decimal = sum.Gross.Add(line.Gross.Decimal)
		sum.Discount.Decimal = sum.Discount.Add(line.Discount.Decimal)
		sum.Tax.Decimal = sum.Tax.Add(line.Tax.Decimal)
		sum.Total.Decimal = sum.Total.Add(line.Total.Decimal)
	}
	return sum, nil
}

func priceLine(i int, mode TaxMode, line PriceLine) (PricedLine, error) {
	none := PricedLine{}
	price, value, rate := line.UnitPrice.Decimal, line.DiscountValue, line.TaxRatePercent
	switch {
	case price.IsNegative():
		return none, ErrValidation(lineField(i, "unitPrice"), "must not be negative")
	case !price.Equal(price.Round(money.MoneyScale)):
		return none, ErrValidation(lineField(i, "unitPrice"), "must have at most 2 decimals")
	case value.IsNegative():
		return none, ErrValidation(lineField(i, "discountValue"), "must not be negative")
	case !value.Equal(value.Round(money.MoneyScale)):
		return none, ErrValidation(lineField(i, "discountValue"), "must have at most 2 decimals")
	}

	gross := line.Quantity.Mul(price).Round(money.MoneyScale)
	if gross.GreaterThanOrEqual(amountLimit) {
		return none, ErrValidation(lineField(i, "unitPrice"), "is too large for the quantity")
	}

	var discount decimal.Decimal
	switch line.DiscountType {
	case DiscountPercent:
		if value.GreaterThan(hundred) {
			return none, ErrValidation(lineField(i, "discountValue"), "must be at most 100 percent")
		}
		discount = gross.Mul(value).DivRound(hundred, money.MoneyScale)
	case DiscountAmount:
		if value.GreaterThan(gross) {
			return none, ErrValidation(lineField(i, "discountValue"), "must not be above the price of the line")
		}
		discount = value
	default:
		return none, ErrValidation(lineField(i, "discountType"), "must be percent or amount")
	}

	net := gross.Sub(discount)
	tax, total := decimal.Zero, net
	switch mode {
	case TaxExcluded:
		tax = net.Mul(rate).DivRound(hundred, money.MoneyScale)
		total = net.Add(tax)
	case TaxIncluded:
		tax = net.Mul(rate).DivRound(hundred.Add(rate), money.MoneyScale)
	case TaxNone:
		rate = decimal.Zero
	}
	if total.GreaterThanOrEqual(amountLimit) {
		return none, ErrValidation(lineField(i, "unitPrice"), "is too large for the quantity")
	}
	return PricedLine{
		Gross: money.Money{Decimal: gross}, Discount: money.Money{Decimal: discount},
		Tax: money.Money{Decimal: tax}, Total: money.Money{Decimal: total},
		TaxRatePercent: rate,
	}, nil
}

// correctTax changes the lines so that their PPN adds up to wanted.
func correctTax(mode TaxMode, lines []PricedLine, wanted decimal.Decimal) error {
	computed, largest := decimal.Zero, -1
	for i, line := range lines {
		computed = computed.Add(line.Tax.Decimal)
		if line.Tax.IsPositive() && (largest < 0 || line.Tax.GreaterThan(lines[largest].Tax.Decimal)) {
			largest = i
		}
	}
	difference := wanted.Sub(computed)
	switch {
	case !wanted.Equal(wanted.Round(money.MoneyScale)):
		return ErrValidation("taxAmount", "must have at most 2 decimals")
	case difference.IsZero():
		return nil
	case wanted.IsNegative():
		return ErrValidation("taxAmount", "must not be negative")
	case largest < 0:
		return ErrValidation("taxAmount", "no line carries PPN")
	case difference.Abs().GreaterThan(maxTaxCorrection):
		return ErrValidation("taxAmount", "differs from the computed PPN by more than 100")
	}

	shares := make([]decimal.Decimal, len(lines))
	left := difference
	for i, line := range lines {
		shares[i] = difference.Mul(line.Tax.Decimal).DivRound(computed, money.MoneyScale)
		left = left.Sub(shares[i])
	}
	shares[largest] = shares[largest].Add(left)

	for i := range lines {
		tax := lines[i].Tax.Add(shares[i])
		total := lines[i].Total.Decimal
		// With PPN on top, the correction changes what is owed; with PPN inside
		// the price, only how much of it is PPN.
		if mode == TaxExcluded {
			total = total.Add(shares[i])
		}
		if tax.IsNegative() || tax.GreaterThan(total) {
			return ErrValidation("taxAmount", "does not fit the lines")
		}
		lines[i].Tax.Decimal, lines[i].Total.Decimal = tax, total
	}
	return nil
}
