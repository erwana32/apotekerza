package domain

import (
	"fmt"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/shopspring/decimal"

	"github.com/erwana32/apotekerza/internal/platform/money"
)

// UnitCostScale is the number of decimals of a batch unit cost (numeric(18,6)).
const UnitCostScale int32 = 6

// maxBatchNumberLength matches the CHECK on stock_batches.
const maxBatchNumberLength = 50

var sourceTypePattern = regexp.MustCompile(`^[a-z_]+$`)

// The first values that no longer fit numeric(18,4), numeric(18,2), and
// numeric(18,6).
var (
	quantityLimit = decimal.New(1, 14)
	valueLimit    = decimal.New(1, 16)
	unitCostLimit = decimal.New(1, 12)
)

// ReceiptLine is one lot to receive.
type ReceiptLine struct {
	ProductID uuid.UUID
	// Quantity is in the product's smallest unit.
	Quantity money.Quantity
	// TotalValue is the cost of the whole line.
	TotalValue money.Money
	// BatchNumber and ExpiryDate are required for a batch-tracked product and
	// must be empty otherwise. Only the calendar date of ExpiryDate counts.
	BatchNumber string
	ExpiryDate  *time.Time
}

// ValidateSource checks the document that causes a movement.
func ValidateSource(sourceType string, sourceID uuid.UUID) error {
	if !sourceTypePattern.MatchString(sourceType) {
		return ErrValidation("sourceType", "may hold lowercase letters and underscores only")
	}
	if sourceID == uuid.Nil {
		return ErrValidation("sourceId", "is required")
	}
	return nil
}

// ValidateReceiptLine checks line i of a receipt dated date. Values are never
// rounded here: too many decimals are the caller's mistake.
func ValidateReceiptLine(i int, line ReceiptLine, tracksBatch bool, date time.Time) error {
	field := func(name string) string { return fmt.Sprintf("lines[%d].%s", i, name) }

	switch q := line.Quantity.Decimal; {
	case !q.IsPositive():
		return ErrValidation(field("quantity"), "must be above zero")
	case !q.Equal(q.Round(money.QuantityScale)):
		return ErrValidation(field("quantity"), "must have at most 4 decimals")
	case q.GreaterThanOrEqual(quantityLimit):
		return ErrValidation(field("quantity"), "is too large")
	}
	switch v := line.TotalValue.Decimal; {
	case v.IsNegative():
		return ErrValidation(field("totalValue"), "must not be negative")
	case !v.Equal(v.Round(money.MoneyScale)):
		return ErrValidation(field("totalValue"), "must have at most 2 decimals")
	case v.GreaterThanOrEqual(valueLimit):
		return ErrValidation(field("totalValue"), "is too large")
	}
	if UnitCost(line).GreaterThanOrEqual(unitCostLimit) {
		return ErrValidation(field("totalValue"), "is too large for the quantity")
	}

	if !tracksBatch {
		if line.BatchNumber != "" || line.ExpiryDate != nil {
			return ErrValidation(field("batchNumber"), "the product is not tracked per batch")
		}
		return nil
	}
	switch {
	case line.BatchNumber == "":
		return ErrBatchRequired.withDetail("field", field("batchNumber"))
	case line.ExpiryDate == nil:
		return ErrExpiryRequired.withDetail("field", field("expiryDate"))
	case line.BatchNumber != strings.TrimSpace(line.BatchNumber):
		return ErrValidation(field("batchNumber"), "must not have leading or trailing spaces")
	case utf8.RuneCountInString(line.BatchNumber) > maxBatchNumberLength:
		return ErrValidation(field("batchNumber"), "must be 1 to 50 characters")
	case calendarDay(*line.ExpiryDate).Before(calendarDay(date)):
		return ErrBatchExpired.withDetail("field", field("expiryDate"))
	}
	return nil
}

// UnitCost is the cost of one smallest unit of the line. The quantity must be
// above zero.
func UnitCost(line ReceiptLine) decimal.Decimal {
	return line.TotalValue.DivRound(line.Quantity.Decimal, UnitCostScale)
}
