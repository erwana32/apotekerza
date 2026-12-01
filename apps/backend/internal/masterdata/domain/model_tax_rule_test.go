package domain_test

import (
	"testing"

	"github.com/google/uuid"
	"github.com/shopspring/decimal"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
)

func TestValidateTaxRatePercent(t *testing.T) {
	tests := []struct {
		rate      string
		wantField string
	}{
		{"0", ""},
		{"11", ""},
		{"11.00", ""},
		{"100", ""},
		{"-0.01", "ratePercent"},
		{"100.01", "ratePercent"},
		{"11.005", "ratePercent"},
	}
	for _, tt := range tests {
		t.Run(tt.rate, func(t *testing.T) {
			rate, err := decimal.NewFromString(tt.rate)
			if err != nil {
				t.Fatal(err)
			}
			err = domain.ValidateTaxRatePercent(rate)
			if tt.wantField == "" {
				if err != nil {
					t.Fatalf("ValidateTaxRatePercent(%s) = %v, want no error", tt.rate, err)
				}
				return
			}
			requireField(t, err, tt.wantField)
		})
	}
}

func TestValidateTaxRule(t *testing.T) {
	eleven, err := decimal.NewFromString("11.00")
	if err != nil {
		t.Fatal(err)
	}
	valid := domain.TaxRule{ID: uuid.New(), Name: "PPN 11%", RatePercent: eleven, IsActive: true}

	if err := domain.ValidateTaxRule(valid); err != nil {
		t.Fatalf("valid tax rule: %v", err)
	}

	blankName := valid
	blankName.Name = "  "
	requireField(t, domain.ValidateTaxRule(blankName), "name")

	tooHigh, err := decimal.NewFromString("101.00")
	if err != nil {
		t.Fatal(err)
	}
	invalidRate := valid
	invalidRate.RatePercent = tooHigh
	requireField(t, domain.ValidateTaxRule(invalidRate), "ratePercent")
}
