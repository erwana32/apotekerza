package domain_test

import (
	"errors"
	"slices"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/shopspring/decimal"

	"github.com/erwana32/apotekerza/internal/inventory/domain"
	"github.com/erwana32/apotekerza/internal/platform/money"
)

var wib = time.FixedZone("WIB", 7*3600)

// id gives each batch of a test a readable, ordered id.
func id(n byte) uuid.UUID { return uuid.UUID{15: n} }

func batch(n byte, expiry, quantity, value, unitCost string) domain.BatchStock {
	b := domain.BatchStock{
		BatchID:    id(n),
		ReceivedAt: time.Date(2026, 1, int(n), 0, 0, 0, 0, time.UTC),
		Quantity:   money.Quantity{Decimal: decimal.RequireFromString(quantity)},
		Value:      money.Money{Decimal: decimal.RequireFromString(value)},
		UnitCost:   decimal.RequireFromString(unitCost),
	}
	if expiry != "" {
		date, err := time.Parse(time.DateOnly, expiry)
		if err != nil {
			panic(err)
		}
		b.ExpiryDate = &date
	}
	return b
}

type taken struct {
	batch           byte
	quantity, value string
}

func TestAllocate_TakesBatchesFirstExpiredFirstOut(t *testing.T) {
	today := time.Date(2026, 12, 31, 1, 0, 0, 0, wib) // 30 December in UTC
	a := batch(1, "2027-03-31", "100", "50000", "500")
	b := batch(2, "2027-09-30", "200", "110000", "550")
	expired := batch(3, "2026-11-30", "50", "20000", "400")

	cases := []struct {
		name     string
		batches  []domain.BatchStock
		quantity string
		want     []taken
	}{
		{"splits across batches and skips the expired one", []domain.BatchStock{expired, b, a}, "130",
			[]taken{{1, "100", "50000"}, {2, "30", "16500"}}},
		{"sells on the expiry date", []domain.BatchStock{batch(1, "2026-12-31", "5", "500", "100")}, "5",
			[]taken{{1, "5", "500"}}},
		{"breaks a tie with the earlier receipt",
			[]domain.BatchStock{batch(2, "2027-03-31", "5", "600", "120"), batch(1, "2027-03-31", "5", "500", "100")}, "6",
			[]taken{{1, "5", "500"}, {2, "1", "120"}}},
		{"leaves batches without expiry for last",
			[]domain.BatchStock{batch(1, "", "5", "500", "100"), batch(3, "", "5", "700", "140"), batch(2, "2030-01-01", "5", "600", "120")}, "11",
			[]taken{{2, "5", "600"}, {1, "5", "500"}, {3, "1", "140"}}},
		{"ignores an empty batch", []domain.BatchStock{batch(1, "2027-01-01", "0", "0", "100"), a}, "1",
			[]taken{{1, "1", "500"}}},
		{"keeps decimal quantities", []domain.BatchStock{a}, "0.2500", []taken{{1, "0.25", "125"}}},
		{"rounds half up", []domain.BatchStock{batch(1, "2027-01-01", "10", "0.05", "0.005")}, "1",
			[]taken{{1, "1", "0.01"}}},
		{"never takes more value than is left", []domain.BatchStock{batch(1, "2027-01-01", "10", "0", "0.005")}, "1",
			[]taken{{1, "1", "0"}}},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			got, err := domain.Allocate(slices.Clone(c.batches), money.Quantity{Decimal: decimal.RequireFromString(c.quantity)}, today)
			if err != nil {
				t.Fatalf("allocate: %v", err)
			}
			if len(got) != len(c.want) {
				t.Fatalf("allocations = %+v, want %+v", got, c.want)
			}
			for i, w := range c.want {
				if got[i].BatchID != id(w.batch) ||
					!got[i].Quantity.Equal(decimal.RequireFromString(w.quantity)) ||
					!got[i].Value.Equal(decimal.RequireFromString(w.value)) {
					t.Errorf("allocation %d = batch %d, %s, %s; want %+v",
						i, got[i].BatchID[15], got[i].Quantity, got[i].Value, w)
				}
			}
		})
	}
}

// 30 tablets bought for 10.000: the three issues add up to the cent.
func TestAllocate_EmptyingABatchLeavesNoCents(t *testing.T) {
	batches := []domain.BatchStock{batch(1, "2027-01-01", "30", "10000", "333.333333")}
	ten := money.Quantity{Decimal: decimal.NewFromInt(10)}
	for _, want := range []string{"3333.33", "3333.33", "3333.34"} {
		got, err := domain.Allocate(batches, ten, time.Date(2026, 12, 31, 0, 0, 0, 0, wib))
		if err != nil {
			t.Fatalf("allocate: %v", err)
		}
		if !got[0].Value.Equal(decimal.RequireFromString(want)) {
			t.Errorf("value = %s, want %s", got[0].Value, want)
		}
	}
	if !batches[0].Quantity.IsZero() || !batches[0].Value.IsZero() {
		t.Errorf("batch keeps quantity %s, value %s", batches[0].Quantity, batches[0].Value)
	}
}

func TestAllocate_Rejects(t *testing.T) {
	cases := []struct {
		name, quantity string
		want           error
	}{
		{"more than the sellable stock", "101", domain.ErrInsufficientStock},
		{"zero", "0", domain.ErrValidation("", "")},
		{"negative", "-1", domain.ErrValidation("", "")},
		{"five decimals", "0.00001", domain.ErrValidation("", "")},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			batches := []domain.BatchStock{
				batch(1, "2027-03-31", "100", "50000", "500"),
				batch(2, "2026-12-30", "50", "20000", "400"), // expired yesterday
			}
			got, err := domain.Allocate(batches, money.Quantity{Decimal: decimal.RequireFromString(c.quantity)},
				time.Date(2026, 12, 31, 0, 0, 0, 0, wib))
			if !errors.Is(err, c.want) || got != nil {
				t.Fatalf("allocations = %+v, error = %v; want %v", got, err, c.want)
			}
			if !batches[0].Quantity.Equal(decimal.NewFromInt(100)) {
				t.Errorf("a rejected issue changed the batch to %s", batches[0].Quantity)
			}
		})
	}
}
