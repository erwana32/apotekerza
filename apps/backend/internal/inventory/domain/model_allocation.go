package domain

import (
	"bytes"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/shopspring/decimal"

	"github.com/erwana32/apotekerza/internal/platform/money"
)

// BatchStock is what one batch still holds in one warehouse.
type BatchStock struct {
	BatchID uuid.UUID
	// ExpiryDate is nil for an implicit batch. Only the calendar date counts.
	ExpiryDate *time.Time
	ReceivedAt time.Time
	Quantity   money.Quantity
	Value      money.Money
	// UnitCost has 6 decimals, more than money.
	UnitCost decimal.Decimal
}

// Allocation is the part of one batch that an issue takes.
type Allocation struct {
	BatchID  uuid.UUID
	Quantity money.Quantity
	Value    money.Money
	UnitCost decimal.Decimal
}

// Allocate picks the batches that an issue of quantity takes, first expired
// first out (ADR-0005). today is read as a calendar date in its own location,
// so pass the date in Asia/Jakarta.
//
// On success it also lowers Quantity and Value in batches, so a second line of
// the same product sees what the first one left. On an error batches is
// untouched.
func Allocate(batches []BatchStock, quantity money.Quantity, today time.Time) ([]Allocation, error) {
	if !quantity.IsPositive() {
		return nil, ErrValidation("quantity", "must be above zero")
	}
	if !quantity.Equal(quantity.Round(money.QuantityScale)) {
		return nil, ErrValidation("quantity", "must have at most 4 decimals")
	}

	// Indexes of the sellable batches, so the caller's order is not changed.
	var order []int
	available := decimal.Zero
	day := calendarDay(today)
	for i, b := range batches {
		if !sellable(b, day) {
			continue
		}
		order = append(order, i)
		available = available.Add(b.Quantity.Decimal)
	}
	if available.LessThan(quantity.Decimal) {
		return nil, ErrInsufficientStock
	}
	slices.SortFunc(order, func(i, j int) int { return compareFEFO(batches[i], batches[j]) })

	var allocations []Allocation
	left := quantity.Decimal
	for _, i := range order {
		if !left.IsPositive() {
			break
		}
		b := &batches[i]
		take := decimal.Min(left, b.Quantity.Decimal)
		value := issueValue(*b, take)
		allocations = append(allocations, Allocation{
			BatchID: b.BatchID, Quantity: money.Quantity{Decimal: take}, Value: value, UnitCost: b.UnitCost,
		})
		b.Quantity = money.Quantity{Decimal: b.Quantity.Sub(take)}
		b.Value = money.Money{Decimal: b.Value.Sub(value.Decimal)}
		left = left.Sub(take)
	}
	return allocations, nil
}

// Sellable adds up what an issue dated today could take from batches.
func Sellable(batches []BatchStock, today time.Time) money.Quantity {
	total := decimal.Zero
	day := calendarDay(today)
	for _, b := range batches {
		if sellable(b, day) {
			total = total.Add(b.Quantity.Decimal)
		}
	}
	return money.Quantity{Decimal: total}
}

// sellable reports whether a batch holds stock that may be sold on day: a batch
// can still be sold on its expiry date.
func sellable(b BatchStock, day time.Time) bool {
	return b.Quantity.IsPositive() && (b.ExpiryDate == nil || !calendarDay(*b.ExpiryDate).Before(day))
}

// issueValue is quantity × unit cost rounded to cents, never more than the batch
// still has. Emptying a batch takes all its value, so no cents stay behind.
func issueValue(b BatchStock, take decimal.Decimal) money.Money {
	if take.Equal(b.Quantity.Decimal) {
		return b.Value
	}
	return money.Money{Decimal: decimal.Min(money.RoundMoney(take.Mul(b.UnitCost)).Decimal, b.Value.Decimal)}
}

// compareFEFO puts the earliest expiry first and batches without an expiry last.
// Within those, the earlier receipt wins; the id makes the order total.
func compareFEFO(a, b BatchStock) int {
	switch {
	case a.ExpiryDate != nil && b.ExpiryDate == nil:
		return -1
	case a.ExpiryDate == nil && b.ExpiryDate != nil:
		return 1
	case a.ExpiryDate != nil && b.ExpiryDate != nil:
		if c := calendarDay(*a.ExpiryDate).Compare(calendarDay(*b.ExpiryDate)); c != 0 {
			return c
		}
	}
	if c := a.ReceivedAt.Compare(b.ReceivedAt); c != 0 {
		return c
	}
	return bytes.Compare(a.BatchID[:], b.BatchID[:])
}

// calendarDay drops the time and the zone, so two dates compare by their
// calendar day only.
func calendarDay(t time.Time) time.Time {
	year, month, day := t.Date()
	return time.Date(year, month, day, 0, 0, 0, 0, time.UTC)
}
