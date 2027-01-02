package money

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/shopspring/decimal"
)

func TestMoney_JSONRoundTrip(t *testing.T) {
	tests := []struct {
		name  string
		input string
		want  string
	}{
		{"whole number", "12500", "12500.00"},
		{"one decimal", "0.1", "0.10"},
		{"negative", "-3.5", "-3.50"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			amount, err := NewMoney(tt.input)
			if err != nil {
				t.Fatal(err)
			}
			data, err := json.Marshal(amount)
			if err != nil {
				t.Fatal(err)
			}
			if got := string(data); got != `"`+tt.want+`"` {
				t.Fatalf("JSON = %s, want %q", got, tt.want)
			}
			var decoded Money
			if err := json.Unmarshal(data, &decoded); err != nil {
				t.Fatal(err)
			}
			if decoded.StringFixed(MoneyScale) != tt.want {
				t.Fatalf("round trip = %s, want %s", decoded.StringFixed(MoneyScale), tt.want)
			}
		})
	}
}

func TestMoney_RejectsJSONNumbers(t *testing.T) {
	for _, input := range []string{`12500.00`, `12500`, `1e3`, `null`} {
		var amount Money
		if err := json.Unmarshal([]byte(input), &amount); err == nil {
			t.Errorf("Unmarshal(%s) succeeded, want error", input)
		}
	}
}

func TestMoney_Rounding(t *testing.T) {
	tests := []struct {
		name  string
		input string
		want  string
	}{
		{"half up", "10.005", "10.01"},
		{"below half", "10.004", "10.00"},
		{"negative half away from zero", "-10.005", "-10.01"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			value, err := decimal.NewFromString(tt.input)
			if err != nil {
				t.Fatal(err)
			}
			if got := RoundMoney(value).StringFixed(MoneyScale); got != tt.want {
				t.Fatalf("RoundMoney(%s) = %s, want %s", tt.input, got, tt.want)
			}
		})
	}
}

func TestQuantity_Conversion(t *testing.T) {
	strips, err := NewQuantity("2")
	if err != nil {
		t.Fatal(err)
	}
	if got := strips.MultipliedBy(10).StringFixed(QuantityScale); got != "20.0000" {
		t.Fatalf("2 strips x 10 = %s, want 20.0000", got)
	}

	tablets, err := NewQuantity("25")
	if err != nil {
		t.Fatal(err)
	}
	if got := tablets.DividedBy(10).StringFixed(QuantityScale); got != "2.5000" {
		t.Fatalf("25 tablets / 10 = %s, want 2.5000", got)
	}

	thirds, err := NewQuantity("10")
	if err != nil {
		t.Fatal(err)
	}
	if got := thirds.DividedBy(3).StringFixed(QuantityScale); got != "3.3333" {
		t.Fatalf("10 / 3 = %s, want 3.3333 (rounded to the quantity scale)", got)
	}
}

func TestMoney_MultipliedBy(t *testing.T) {
	het, err := NewMoney("1000.00")
	if err != nil {
		t.Fatal(err)
	}
	if got := het.MultipliedBy(10).StringFixed(MoneyScale); got != "10000.00" {
		t.Fatalf("1000.00 x 10 = %s, want 10000.00", got)
	}
}

func TestQuantity_RoundAndJSON(t *testing.T) {
	value, err := NewQuantity("1.23445")
	if err != nil {
		t.Fatal(err)
	}
	rounded := RoundQuantity(value.Decimal)
	if got := rounded.StringFixed(QuantityScale); got != "1.2345" {
		t.Fatalf("RoundQuantity = %s, want 1.2345", got)
	}
	data, err := json.Marshal(rounded)
	if err != nil {
		t.Fatal(err)
	}
	if got := string(data); got != `"1.2345"` {
		t.Fatalf("JSON = %s, want \"1.2345\"", got)
	}
}

// A huge exponent would make every later rounding allocate without bound.
func TestParse_RejectsExponentsAndVeryLongStrings(t *testing.T) {
	for _, input := range []string{"1e999999999", "1E5", "1e-999999999", strings.Repeat("9", 41)} {
		if _, err := NewMoney(input); err == nil {
			t.Errorf("NewMoney(%.20q) succeeded", input)
		}
		if _, err := NewQuantity(input); err == nil {
			t.Errorf("NewQuantity(%.20q) succeeded", input)
		}
		var amount Money
		if err := amount.UnmarshalJSON([]byte(`"` + input + `"`)); err == nil {
			t.Errorf("UnmarshalJSON(%.20q) succeeded", input)
		}
	}
}
