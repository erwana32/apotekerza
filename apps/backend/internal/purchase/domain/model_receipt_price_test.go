package domain

import (
	"fmt"
	"strings"
	"testing"

	"github.com/shopspring/decimal"
)

func priceOf(qty, price string, discountType DiscountType, discount, rate string) PriceLine {
	return PriceLine{
		Quantity: quantity(qty), UnitPrice: amount(price), DiscountType: discountType,
		DiscountValue: decimal.RequireFromString(discount), TaxRatePercent: decimal.RequireFromString(rate),
	}
}

// summary is each line as gross/discount/tax/total, then the sums the same way.
func summary(p Pricing) string {
	parts := make([]string, 0, len(p.Lines)+1)
	for _, l := range p.Lines {
		parts = append(parts, fmt.Sprintf("%s/%s/%s/%s", l.Gross, l.Discount, l.Tax, l.Total))
	}
	parts = append(parts, fmt.Sprintf("%s/%s/%s/%s", p.Gross, p.Discount, p.Tax, p.Total))
	return strings.Join(parts, " ")
}

func TestPriceReceipt(t *testing.T) {
	boxes := priceOf("2", "500000", DiscountPercent, "5", "11")
	strips := priceOf("3", "10000", DiscountPercent, "0", "11")
	small := priceOf("1", "1000", DiscountPercent, "0", "11")
	double := priceOf("1", "2000", DiscountPercent, "0", "11")

	tests := []struct {
		name       string
		mode       TaxMode
		lines      []PriceLine
		correction string
		want       string
	}{
		{name: "PPN on top, after the discount", mode: TaxExcluded, lines: []PriceLine{boxes},
			want: "1000000/50000/104500/1054500 1000000/50000/104500/1054500"},
		{name: "PPN inside the price", mode: TaxIncluded, lines: []PriceLine{strips},
			want: "30000/0/2972.97/30000 30000/0/2972.97/30000"},
		{name: "not taxed", mode: TaxNone, lines: []PriceLine{boxes},
			want: "1000000/50000/0/950000 1000000/50000/0/950000"},
		{name: "a product without a tax rule", mode: TaxExcluded,
			lines: []PriceLine{priceOf("1", "1000", DiscountPercent, "0", "0"), small},
			want:  "1000/0/0/1000 1000/0/110/1110 2000/0/110/2110"},
		{name: "rupiah discount", mode: TaxExcluded,
			lines: []PriceLine{priceOf("2", "5000", DiscountAmount, "1000", "11")},
			want:  "10000/1000/990/9990 10000/1000/990/9990"},
		{name: "bonus goods", mode: TaxExcluded,
			lines: []PriceLine{priceOf("5", "1000", DiscountPercent, "100", "11")},
			want:  "5000/5000/0/0 5000/5000/0/0"},
		{name: "rounded half up", mode: TaxNone,
			lines: []PriceLine{priceOf("0.5", "0.01", DiscountPercent, "0", "0")},
			want:  "0.01/0/0/0.01 0.01/0/0/0.01"},
		{name: "PPN corrected and shared", mode: TaxExcluded, lines: []PriceLine{small, double},
			correction: "331", want: "1000/0/110.33/1110.33 2000/0/220.67/2220.67 3000/0/331/3331"},
		{name: "PPN corrected downwards", mode: TaxExcluded, lines: []PriceLine{boxes},
			correction: "104499", want: "1000000/50000/104499/1054499 1000000/50000/104499/1054499"},
		{name: "correcting PPN inside the price keeps the total", mode: TaxIncluded,
			lines: []PriceLine{strips}, correction: "2973",
			want: "30000/0/2973/30000 30000/0/2973/30000"},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			got, err := priceReceipt(test.mode, test.lines, test.correction)
			if err != nil {
				t.Fatalf("price: %v", err)
			}
			if s := summary(got); s != test.want {
				t.Errorf("pricing = %s, want %s", s, test.want)
			}
		})
	}
}

func TestPriceReceipt_Rejects(t *testing.T) {
	line := priceOf("2", "500000", DiscountPercent, "0", "11")
	change := func(f func(*PriceLine)) []PriceLine {
		l := line
		f(&l)
		return []PriceLine{l}
	}
	tests := []struct {
		name       string
		mode       TaxMode
		lines      []PriceLine
		correction string
		field      string
	}{
		{name: "unknown mode", mode: "later", lines: []PriceLine{line}, field: "taxMode"},
		{name: "negative price", lines: change(func(l *PriceLine) { l.UnitPrice = amount("-1") }),
			field: "lines[0].unitPrice"},
		{name: "three decimals in a price", lines: change(func(l *PriceLine) { l.UnitPrice = amount("1.001") }),
			field: "lines[0].unitPrice"},
		{name: "price too large", lines: change(func(l *PriceLine) { l.UnitPrice = amount("9999999999999999") }),
			field: "lines[0].unitPrice"},
		{name: "unknown discount type", lines: change(func(l *PriceLine) { l.DiscountType = "" }),
			field: "lines[0].discountType"},
		{name: "more than 100 percent",
			lines: change(func(l *PriceLine) { l.DiscountValue = decimal.RequireFromString("101") }),
			field: "lines[0].discountValue"},
		{name: "discount above the line", lines: change(func(l *PriceLine) {
			l.DiscountType, l.DiscountValue = DiscountAmount, decimal.RequireFromString("1000001")
		}), field: "lines[0].discountValue"},
		{name: "correction above 100", lines: []PriceLine{line}, correction: "110101", field: "taxAmount"},
		{name: "correction without PPN", mode: TaxNone, lines: []PriceLine{line}, correction: "1",
			field: "taxAmount"},
		{name: "correction with three decimals", lines: []PriceLine{line}, correction: "110000.001",
			field: "taxAmount"},
		{name: "correction above a tiny line", mode: TaxIncluded,
			lines: []PriceLine{priceOf("1", "50", DiscountPercent, "0", "11")}, correction: "100",
			field: "taxAmount"},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			mode := test.mode
			if mode == "" {
				mode = TaxExcluded
			}
			_, err := priceReceipt(mode, test.lines, test.correction)
			wantError(t, err, "VALIDATION_FAILED", test.field)
		})
	}
}

// priceReceipt passes an empty correction as none.
func priceReceipt(mode TaxMode, lines []PriceLine, correction string) (Pricing, error) {
	if correction == "" {
		return PriceReceipt(mode, lines, nil, InvoiceAmounts{})
	}
	wanted := amount(correction)
	return PriceReceipt(mode, lines, &wanted, InvoiceAmounts{})
}

func TestPriceReceipt_SharesTheInvoiceAmounts(t *testing.T) {
	lines := []PriceLine{
		priceOf("1", "1000", DiscountPercent, "0", "11"),
		priceOf("1", "2000", DiscountPercent, "0", "11"),
	}
	got, err := PriceReceipt(TaxExcluded, lines, nil, InvoiceAmounts{
		DiscountType: DiscountAmount, DiscountValue: decimal.NewFromInt(300),
		OtherCost: amount("100"), Cashback: amount("0"),
	})
	if err != nil {
		t.Fatalf("price: %v", err)
	}
	// PPN comes after the discount; the other cost after PPN, by amount.
	want := "900/99/999/33.33/1032.33 1800/198/1998/66.67/2064.67"
	parts := make([]string, len(got.Lines))
	for i, l := range got.Lines {
		parts[i] = fmt.Sprintf("%s/%s/%s/%s/%s", l.Total.Sub(l.Tax.Decimal), l.Tax, l.Total, l.Other, l.Cost)
	}
	if s := strings.Join(parts, " "); s != want {
		t.Errorf("lines = %s, want %s", s, want)
	}
	if got.Total.String() != "3097" || got.InvoiceDiscount.String() != "300" || got.Tax.String() != "297" {
		t.Errorf("sums = total %s, discount %s, tax %s", got.Total, got.InvoiceDiscount, got.Tax)
	}
}

func TestPriceReceipt_RejectsWrongInvoiceAmounts(t *testing.T) {
	line := []PriceLine{priceOf("1", "1000", DiscountPercent, "0", "0")}
	free := []PriceLine{priceOf("1", "0", DiscountPercent, "0", "0")}
	tests := map[string]struct {
		lines   []PriceLine
		invoice InvoiceAmounts
		field   string
	}{
		"discount above the lines": {line,
			InvoiceAmounts{DiscountType: DiscountAmount, DiscountValue: decimal.NewFromInt(1001)}, "discountValue"},
		"over 100 percent": {line,
			InvoiceAmounts{DiscountType: DiscountPercent, DiscountValue: decimal.NewFromInt(101)}, "discountValue"},
		"cost with nothing priced": {free, InvoiceAmounts{OtherCost: amount("1")}, "otherCostAmount"},
		"cashback above the total": {line, InvoiceAmounts{Cashback: amount("1001")}, "cashbackAmount"},
	}
	for name, test := range tests {
		t.Run(name, func(t *testing.T) {
			_, err := PriceReceipt(TaxExcluded, test.lines, nil, test.invoice)
			wantError(t, err, "VALIDATION_FAILED", test.field)
		})
	}
}

// Rounding each share on its own once left a negative one, which the database
// refuses.
func TestProportional_NeverGivesAShareOutsideItsLine(t *testing.T) {
	one := decimal.NewFromInt(1)
	weights := []decimal.Decimal{one, one, one, one, decimal.Zero}
	for _, amount := range []string{"0.02", "3.99", "-0.02", "-3.99"} {
		total := decimal.Zero
		for i, share := range proportional(decimal.RequireFromString(amount), weights) {
			total = total.Add(share)
			if share.Abs().GreaterThan(weights[i]) || share.Sign()*decimal.RequireFromString(amount).Sign() < 0 {
				t.Errorf("%s: share %d = %s", amount, i, share)
			}
		}
		if !total.Equal(decimal.RequireFromString(amount)) {
			t.Errorf("%s: shares add up to %s", amount, total)
		}
	}
}

func TestPriceReceipt_RejectsAnUnknownInvoiceDiscountType(t *testing.T) {
	_, err := PriceReceipt(TaxNone, []PriceLine{priceOf("1", "1", DiscountPercent, "0", "0")}, nil,
		InvoiceAmounts{DiscountType: "x"})
	wantError(t, err, "VALIDATION_FAILED", "discountType")
}
