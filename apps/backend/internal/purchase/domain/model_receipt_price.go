package domain

import (
	"slices"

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

// InvoiceAmounts are the amounts of a whole invoice, shared over its lines.
type InvoiceAmounts struct {
	// DiscountType empty means no discount. The discount comes before PPN.
	DiscountType  DiscountType
	DiscountValue decimal.Decimal
	// OtherCost adds to what is owed and Cashback takes from it, both after PPN.
	OtherCost, Cashback money.Money
}

// PricedLine is the money of one line. Total is its amount on the invoice, PPN
// included; Cost adds its share of the other costs less the cashback, and is
// what is owed for it and what the stock costs.
type PricedLine struct {
	Gross, Discount, Tax, Total  money.Money
	InvoiceDiscount, Other, Cost money.Money
	// TaxRatePercent is zero when the line carries no PPN.
	TaxRatePercent decimal.Decimal
}

// Pricing is the money of a receipt: its lines and their sums.
type Pricing struct {
	Lines []PricedLine
	// Discount is that of the lines; Total is what is owed.
	Gross, Discount, Tax, Total          money.Money
	InvoiceDiscount, OtherCost, Cashback money.Money
}

// PriceReceipt computes a receipt. Each line is rounded to 2 decimals (half up):
// its gross, its discount, and its PPN. taxCorrection, if given, replaces the
// computed PPN of the receipt; the difference is shared by the taxed lines in
// proportion to their PPN, and what rounding leaves goes to the largest.
func PriceReceipt(mode TaxMode, lines []PriceLine, taxCorrection *money.Money, invoice InvoiceAmounts) (Pricing, error) {
	switch mode {
	case TaxExcluded, TaxIncluded, TaxNone:
	default:
		return Pricing{}, ErrValidation("taxMode", "must be excluded, included, or none")
	}

	priced := make([]PricedLine, len(lines))
	for i, line := range lines {
		result, err := priceLine(i, line)
		if err != nil {
			return Pricing{}, err
		}
		priced[i] = result
	}
	if err := discountInvoice(priced, invoice); err != nil {
		return Pricing{}, err
	}
	for i := range priced {
		if err := addTax(i, mode, &priced[i]); err != nil {
			return Pricing{}, err
		}
	}
	if taxCorrection != nil {
		if err := correctTax(mode, priced, taxCorrection.Decimal); err != nil {
			return Pricing{}, err
		}
	}

	if err := shareOtherAmounts(priced, invoice); err != nil {
		return Pricing{}, err
	}

	sum := Pricing{Lines: priced, OtherCost: invoice.OtherCost, Cashback: invoice.Cashback}
	for _, line := range priced {
		sum.InvoiceDiscount.Decimal = sum.InvoiceDiscount.Add(line.InvoiceDiscount.Decimal)
		sum.Gross.Decimal = sum.Gross.Add(line.Gross.Decimal)
		sum.Discount.Decimal = sum.Discount.Add(line.Discount.Decimal)
		sum.Tax.Decimal = sum.Tax.Add(line.Tax.Decimal)
		sum.Total.Decimal = sum.Total.Add(line.Cost.Decimal)
	}
	return sum, nil
}

// priceLine is the line before PPN; Total holds its net until addTax.
func priceLine(i int, line PriceLine) (PricedLine, error) {
	none := PricedLine{}
	price, value := line.UnitPrice.Decimal, line.DiscountValue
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

	return PricedLine{
		Gross: money.Money{Decimal: gross}, Discount: money.Money{Decimal: discount},
		Total:          money.Money{Decimal: gross.Sub(discount)},
		TaxRatePercent: line.TaxRatePercent,
	}, nil
}

// addTax turns the net of a line into its amount with PPN.
func addTax(i int, mode TaxMode, line *PricedLine) error {
	net, rate := line.Total.Decimal, line.TaxRatePercent
	tax, total := decimal.Zero, net
	switch mode {
	case TaxExcluded:
		tax = net.Mul(rate).DivRound(hundred, money.MoneyScale)
		total = net.Add(tax)
	case TaxIncluded:
		tax = net.Mul(rate).DivRound(hundred.Add(rate), money.MoneyScale)
	case TaxNone:
		line.TaxRatePercent = decimal.Zero
	}
	if total.GreaterThanOrEqual(amountLimit) {
		return ErrValidation(lineField(i, "unitPrice"), "is too large for the quantity")
	}
	line.Tax.Decimal, line.Total.Decimal = tax, total
	return nil
}

// discountInvoice shares the invoice discount over the nets of the lines.
func discountInvoice(lines []PricedLine, invoice InvoiceAmounts) error {
	value := invoice.DiscountValue
	switch invoice.DiscountType {
	case "", DiscountPercent, DiscountAmount:
	default:
		return ErrValidation("discountType", "must be percent or amount")
	}
	if value.IsZero() {
		return nil
	}
	if value.IsNegative() || !value.Equal(value.Round(money.MoneyScale)) {
		return ErrValidation("discountValue", "must be a positive amount with at most 2 decimals")
	}
	nets, sum := totals(lines)
	var discount decimal.Decimal
	switch invoice.DiscountType {
	case DiscountPercent:
		if value.GreaterThan(hundred) {
			return ErrValidation("discountValue", "must be at most 100 percent")
		}
		discount = sum.Mul(value).DivRound(hundred, money.MoneyScale)
	case DiscountAmount:
		if value.GreaterThan(sum) {
			return ErrValidation("discountValue", "must not be above the price of the lines")
		}
		discount = value
	default:
		return ErrValidation("discountType", "must be percent or amount")
	}
	if discount.IsZero() {
		return nil
	}
	for i, share := range proportional(discount, nets) {
		lines[i].InvoiceDiscount.Decimal = share
		lines[i].Total.Decimal = lines[i].Total.Sub(share)
	}
	return nil
}

// shareOtherAmounts sets the cost of each line: its total with its share of the
// other costs less the cashback.
func shareOtherAmounts(lines []PricedLine, invoice InvoiceAmounts) error {
	for field, amount := range map[string]decimal.Decimal{
		"otherCostAmount": invoice.OtherCost.Decimal, "cashbackAmount": invoice.Cashback.Decimal,
	} {
		if amount.IsNegative() || !amount.Equal(amount.Round(money.MoneyScale)) || amount.GreaterThanOrEqual(amountLimit) {
			return ErrValidation(field, "must be a positive amount with at most 2 decimals")
		}
	}
	amounts, sum := totals(lines)
	difference := invoice.OtherCost.Sub(invoice.Cashback.Decimal)
	if !difference.IsZero() && sum.IsZero() {
		return ErrValidation("otherCostAmount", "needs a line with a price to be shared over")
	}
	if sum.Add(difference).IsNegative() {
		return ErrValidation("cashbackAmount", "must not be above what is owed")
	}
	shares := make([]decimal.Decimal, len(lines))
	if !difference.IsZero() {
		shares = proportional(difference, amounts)
	}
	for i := range lines {
		lines[i].Other.Decimal = shares[i]
		lines[i].Cost.Decimal = lines[i].Total.Add(shares[i])
		if lines[i].Cost.IsNegative() || lines[i].Cost.GreaterThanOrEqual(amountLimit) {
			return ErrValidation("cashbackAmount", "does not fit the lines")
		}
	}
	return nil
}

// totals returns the Total of each line and their sum.
func totals(lines []PricedLine) ([]decimal.Decimal, decimal.Decimal) {
	amounts, sum := make([]decimal.Decimal, len(lines)), decimal.Zero
	for i, line := range lines {
		amounts[i] = line.Total.Decimal
		sum = sum.Add(line.Total.Decimal)
	}
	return amounts, sum
}

// proportional splits amount over the weights in whole cents: each share is
// rounded down and the cents left go to the largest remainders. A share is
// therefore never of the other sign, never given to a zero weight, and never
// above its weight while the amount is at most their sum. The weights must not
// all be zero.
func proportional(amount decimal.Decimal, weights []decimal.Decimal) []decimal.Decimal {
	sum := decimal.Zero
	for _, weight := range weights {
		sum = sum.Add(weight)
	}
	size, cent := amount.Abs(), decimal.New(1, -money.MoneyScale)
	shares, rests, order := make([]decimal.Decimal, len(weights)), make([]decimal.Decimal, len(weights)), make([]int, len(weights))
	left := size
	for i, weight := range weights {
		// QuoRem is exact: rest is what rounding down left, times sum.
		shares[i], rests[i] = size.Mul(weight).QuoRem(sum, money.MoneyScale)
		left = left.Sub(shares[i])
		order[i] = i
	}
	slices.SortStableFunc(order, func(a, b int) int { return rests[b].Cmp(rests[a]) })
	for _, i := range order {
		if !left.IsPositive() {
			break
		}
		shares[i] = shares[i].Add(cent)
		left = left.Sub(cent)
	}
	if amount.IsNegative() {
		for i := range shares {
			shares[i] = shares[i].Neg()
		}
	}
	return shares
}

// correctTax changes the lines so that their PPN adds up to wanted.
func correctTax(mode TaxMode, lines []PricedLine, wanted decimal.Decimal) error {
	computed := decimal.Zero
	for _, line := range lines {
		computed = computed.Add(line.Tax.Decimal)
	}
	difference := wanted.Sub(computed)
	switch {
	case !wanted.Equal(wanted.Round(money.MoneyScale)):
		return ErrValidation("taxAmount", "must have at most 2 decimals")
	case difference.IsZero():
		return nil
	case wanted.IsNegative():
		return ErrValidation("taxAmount", "must not be negative")
	case !computed.IsPositive():
		return ErrValidation("taxAmount", "no line carries PPN")
	case difference.Abs().GreaterThan(maxTaxCorrection):
		return ErrValidation("taxAmount", "differs from the computed PPN by more than 100")
	}

	taxes := make([]decimal.Decimal, len(lines))
	for i, line := range lines {
		taxes[i] = line.Tax.Decimal
	}
	shares := proportional(difference, taxes)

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
