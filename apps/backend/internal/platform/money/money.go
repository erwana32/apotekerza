// Package money holds decimal wrappers for money and item quantities.
package money

import (
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/shopspring/decimal"
)

const (
	// MoneyScale is the number of decimal places used for money (numeric(18,2)).
	MoneyScale int32 = 2
	// QuantityScale is the number of decimal places used for quantities (numeric(18,4)).
	QuantityScale int32 = 4
)

// Money is an amount of money. It never uses floating point.
type Money struct{ decimal.Decimal }

// Quantity is an item quantity in the product's smallest unit.
type Quantity struct{ decimal.Decimal }

// maxDecimalLength is more than numeric(18,4) needs.
const maxDecimalLength = 40

// ParseDecimal reads a plain decimal string. Exponents and very long input are
// refused: rounding a number such as 1e999999999 would allocate without bound.
func ParseDecimal(value string) (decimal.Decimal, error) {
	if len(value) > maxDecimalLength || strings.ContainsAny(value, "eE") {
		return decimal.Decimal{}, errors.New("money: not a plain decimal string")
	}
	return decimal.NewFromString(value)
}

// NewMoney parses a decimal string into Money.
func NewMoney(value string) (Money, error) {
	amount, err := ParseDecimal(value)
	if err != nil {
		return Money{}, fmt.Errorf("money: parse %q: %w", value, err)
	}
	return Money{amount}, nil
}

// NewQuantity parses a decimal string into Quantity.
func NewQuantity(value string) (Quantity, error) {
	amount, err := ParseDecimal(value)
	if err != nil {
		return Quantity{}, fmt.Errorf("money: parse quantity %q: %w", value, err)
	}
	return Quantity{amount}, nil
}

// MultipliedBy returns m × factor without rounding, e.g. an HET per smallest
// unit times a unit's conversion factor, or a unit price times a quantity.
func (m Money) MultipliedBy(factor int) Money {
	return Money{m.Mul(decimal.NewFromInt(int64(factor)))}
}

// MultipliedBy returns q × factor, exact because factor is a whole number, e.g.
// 2 strips of 10 tablets is 20 tablets.
func (q Quantity) MultipliedBy(factor int) Quantity {
	return Quantity{q.Mul(decimal.NewFromInt(int64(factor)))}
}

// DividedBy returns q / factor rounded to QuantityScale, e.g. 25 tablets is 2.5
// strips when a strip is 10 tablets.
func (q Quantity) DividedBy(factor int) Quantity {
	return Quantity{q.Decimal.Div(decimal.NewFromInt(int64(factor))).Round(QuantityScale)}
}

// RoundMoney rounds to two decimals, half away from zero. Callers choose where
// this happens; finance documents the exact rounding points when implemented.
func RoundMoney(value decimal.Decimal) Money {
	return Money{value.Round(MoneyScale)}
}

// RoundQuantity rounds to four decimals, half away from zero.
func RoundQuantity(value decimal.Decimal) Quantity {
	return Quantity{value.Round(QuantityScale)}
}

func (m Money) MarshalJSON() ([]byte, error) {
	return []byte(`"` + m.StringFixed(MoneyScale) + `"`), nil
}

func (q Quantity) MarshalJSON() ([]byte, error) {
	return []byte(`"` + q.StringFixed(QuantityScale) + `"`), nil
}

func (m *Money) UnmarshalJSON(data []byte) error {
	amount, err := parseDecimalString(data)
	if err != nil {
		return err
	}
	*m = Money{amount}
	return nil
}

func (q *Quantity) UnmarshalJSON(data []byte) error {
	amount, err := parseDecimalString(data)
	if err != nil {
		return err
	}
	*q = Quantity{amount}
	return nil
}

// parseDecimalString accepts only a quoted decimal string. JSON numbers are
// rejected so precision cannot be lost before parsing.
func parseDecimalString(data []byte) (decimal.Decimal, error) {
	if len(data) < 2 || data[0] != '"' || data[len(data)-1] != '"' {
		return decimal.Decimal{}, fmt.Errorf("money: expected a decimal string, got %s", data)
	}
	var value string
	if err := json.Unmarshal(data, &value); err != nil {
		return decimal.Decimal{}, fmt.Errorf("money: decode decimal string: %w", err)
	}
	amount, err := ParseDecimal(value)
	if err != nil {
		return decimal.Decimal{}, fmt.Errorf("money: parse %q: %w", value, err)
	}
	return amount, nil
}
