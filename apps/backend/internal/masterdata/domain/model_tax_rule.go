package domain

import (
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/shopspring/decimal"
)

// TaxRule is a VAT rule. The rate is stored as the percent the user types
// (11.00 for 11%), so the UI needs no conversion. A product points at a rule;
// changing the rule changes the rate everywhere. No rule is seeded: the
// pharmacy creates its own (which products are taxable is Needs APJ
// confirmation).
type TaxRule struct {
	ID          uuid.UUID
	Name        string
	RatePercent decimal.Decimal
	IsActive    bool
	CreatedAt   time.Time
	CreatedBy   *UserRef
	UpdatedAt   time.Time
	UpdatedBy   *UserRef
}

// maxTaxRatePercent is the upper bound of a rate, matching the CHECK in the
// tax rule migration.
var maxTaxRatePercent = decimal.NewFromInt(100)

// ValidateTaxRule enforces a non-blank name and a rate from 0 to 100 with at
// most two decimals (numeric(5,2)).
func ValidateTaxRule(r TaxRule) error {
	if strings.TrimSpace(r.Name) == "" {
		return ErrValidation("name", "must not be blank")
	}
	return ValidateTaxRatePercent(r.RatePercent)
}

// ValidateTaxRatePercent enforces 0 <= rate <= 100 with at most two decimals.
func ValidateTaxRatePercent(rate decimal.Decimal) error {
	if rate.IsNegative() {
		return ErrValidation("ratePercent", "must not be negative")
	}
	if rate.GreaterThan(maxTaxRatePercent) {
		return ErrValidation("ratePercent", "must not be greater than 100")
	}
	if !rate.Equal(rate.Truncate(2)) {
		return ErrValidation("ratePercent", "must have at most two decimals")
	}
	return nil
}
