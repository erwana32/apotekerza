package domain

import (
	"fmt"
	"slices"
	"time"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/platform/money"
)

// The names a sale has in the stock book, the journal, and the audit trail.
const (
	SourceSale   = "sale"
	EntitySale   = "sale"
	ActionCreate = "create"
)

// The reasons a product cannot be sold here.
const (
	BlockedNotSold      = "not_sold"
	BlockedPrescription = "prescription"
)

// jakarta is WIB, which has no daylight saving time.
var jakarta = time.FixedZone("WIB", 7*60*60)

// LineInput is one line as the cashier entered it.
type LineInput struct {
	ProductID, UnitID uuid.UUID
	Quantity          money.Quantity
}

// NewSale is a sale as requested, before it is priced and posted.
type NewSale struct {
	ClientRequestID uuid.UUID
	ClientCreatedAt time.Time
	Lines           []LineInput
	Tendered        money.Money
	// ExpectedTotal is the total the cashier saw.
	ExpectedTotal money.Money
}

// Product is what decides whether a product may be sold.
type Product struct {
	// DrugClass is empty for goods that are not drugs.
	DrugClass            string
	RequiresPrescription bool
	IsSold               bool
}

// prescriptionClasses need a prescription whatever the product's switch says.
// Needs APJ confirmation.
var prescriptionClasses = []string{"prescription", "oot", "psychotropic", "narcotic", "precursor"}

// Blocked returns why the product cannot be sold, or an empty string.
func (p Product) Blocked() string {
	switch {
	case !p.IsSold:
		return BlockedNotSold
	case p.RequiresPrescription || slices.Contains(prescriptionClasses, p.DrugClass):
		return BlockedPrescription
	}
	return ""
}

// SaleDate is the calendar date of a moment in Asia/Jakarta, as a UTC midnight,
// which is how dates are stored.
func SaleDate(now time.Time) time.Time {
	year, month, day := now.In(jakarta).Date()
	return time.Date(year, month, day, 0, 0, 0, 0, time.UTC)
}

// SalePeriod is the first day of the month whose counter numbers the sale.
func SalePeriod(saleDate time.Time) time.Time {
	year, month, _ := saleDate.Date()
	return time.Date(year, month, 1, 0, 0, 0, 0, time.UTC)
}

// SaleNumber formats an invoice number, PJ/YYYY/MM/NNNNN. A month with more
// than 99999 sales gets a longer number, never a shortened one.
func SaleNumber(saleDate time.Time, sequence int32) string {
	return fmt.Sprintf("PJ/%s/%05d", saleDate.Format("2006/01"), sequence)
}
