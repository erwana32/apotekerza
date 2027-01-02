package domain

import (
	"errors"
	"math/rand/v2"
	"testing"

	"github.com/shopspring/decimal"

	"github.com/erwana32/apotekerza/internal/platform/money"
)

func priceLineOf(quantity, price string) PriceLine {
	return PriceLine{
		Quantity:  money.Quantity{Decimal: decimal.RequireFromString(quantity)},
		UnitPrice: money.Money{Decimal: decimal.RequireFromString(price)},
	}
}

func cash(amount string) money.Money {
	return money.Money{Decimal: decimal.RequireFromString(amount)}
}

func TestPriceSale_WorkedExample(t *testing.T) {
	sale, err := PriceSale([]PriceLine{priceLineOf("2", "5550"), priceLineOf("3", "1000")})
	if err != nil {
		t.Fatalf("price: %v", err)
	}
	sale, err = sale.Paid(cash("20000"))
	if err != nil {
		t.Fatalf("pay: %v", err)
	}
	got := sale.Total.StringFixed(2) + " " + sale.Subtotal.StringFixed(2) + " " +
		sale.Tax.StringFixed(2) + " " + sale.Change.StringFixed(2)
	if got != "14100.00 14100.00 0.00 5900.00" {
		t.Errorf("total subtotal tax change = %s", got)
	}
}

func TestPriceSale_RoundsEachLineHalfUp(t *testing.T) {
	sale, err := PriceSale([]PriceLine{priceLineOf("0.5", "333.33"), priceLineOf("0.5", "333.33")})
	if err != nil {
		t.Fatalf("price: %v", err)
	}
	// 166.665 rounds to 166.67 on each line, so the sale is 333.34, not 333.33.
	if sale.Total.StringFixed(2) != "333.34" {
		t.Errorf("total = %s, want 333.34", sale.Total.StringFixed(2))
	}
}

func TestPriceSale_Rejects(t *testing.T) {
	good := priceLineOf("1", "1000")
	many := make([]PriceLine, MaxSaleLines+1)
	for i := range many {
		many[i] = good
	}
	cases := map[string][]PriceLine{
		"no lines":           nil,
		"too many lines":     many,
		"zero quantity":      {priceLineOf("0", "1000")},
		"negative quantity":  {priceLineOf("-1", "1000")},
		"five decimals":      {priceLineOf("1.00001", "1000")},
		"no selling price":   {priceLineOf("1", "0")},
		"price three places": {priceLineOf("1", "1.005")},
		"worth nothing":      {priceLineOf("0.0001", "1")},
		"too large":          {priceLineOf("100000000", "100000000")},
	}
	for name, lines := range cases {
		if _, err := PriceSale(lines); !errors.Is(err, ErrValidation("", "")) {
			t.Errorf("%s: error = %v, want VALIDATION_FAILED", name, err)
		}
	}
}

func TestPricing_Paid(t *testing.T) {
	sale, err := PriceSale([]PriceLine{priceLineOf("1", "1000")})
	if err != nil {
		t.Fatalf("price: %v", err)
	}
	if paid, err := sale.Paid(cash("1000")); err != nil || !paid.Change.IsZero() {
		t.Errorf("exact money: change = %s, %v", paid.Change, err)
	}
	if _, err := sale.Paid(cash("999.99")); !errors.Is(err, ErrPaymentInsufficient) {
		t.Errorf("one sen short: error = %v", err)
	}
	for _, amount := range []string{"-1", "1000.005"} {
		if _, err := sale.Paid(cash(amount)); !errors.Is(err, ErrValidation("", "")) {
			t.Errorf("%s: error = %v, want VALIDATION_FAILED", amount, err)
		}
	}
}

// The sale balance identity (docs/modules/pos.md), over many random sales.
func TestPriceSale_Balances(t *testing.T) {
	random := rand.New(rand.NewPCG(1, 2))
	for range 2000 {
		lines := make([]PriceLine, 1+random.IntN(10))
		for i := range lines {
			lines[i] = PriceLine{
				// 1.0000 to 1000.9999 units at 1.00 to 100000.99.
				Quantity:  money.Quantity{Decimal: decimal.New(10_000+random.Int64N(10_000_000), -4)},
				UnitPrice: money.Money{Decimal: decimal.New(100+random.Int64N(10_000_000), -2)},
			}
		}
		sale, err := PriceSale(lines)
		if err != nil {
			t.Fatalf("price %+v: %v", lines, err)
		}
		sale, err = sale.Paid(money.Money{Decimal: sale.Total.Add(decimal.New(random.Int64N(1_000_000), -2))})
		if err != nil {
			t.Fatalf("pay: %v", err)
		}
		sum := decimal.Zero
		for i, line := range sale.Lines {
			if !line.Subtotal.Add(line.Tax.Decimal).Equal(line.Total.Decimal) ||
				!line.Total.Equal(lines[i].Quantity.Mul(lines[i].UnitPrice.Decimal).Round(2)) {
				t.Fatalf("line %d does not add up: %+v", i, line)
			}
			sum = sum.Add(line.Total.Decimal)
		}
		if !sum.Equal(sale.Total.Decimal) || !sale.Subtotal.Add(sale.Tax.Decimal).Equal(sale.Total.Decimal) ||
			sale.Change.IsNegative() || !sale.Tendered.Sub(sale.Change.Decimal).Equal(sale.Total.Decimal) {
			t.Fatalf("sale does not balance: %+v", sale)
		}
	}
}
