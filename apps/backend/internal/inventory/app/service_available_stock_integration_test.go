//go:build integration

package app_test

import (
	"context"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/erwana32/apotekerza/internal/inventory/app"
	"github.com/erwana32/apotekerza/internal/platform/db"
	"github.com/erwana32/apotekerza/internal/platform/ids"
	"github.com/erwana32/apotekerza/internal/platform/testutil"
)

func TestAvailable_CountsWhatASaleCouldTake(t *testing.T) {
	pool := testutil.NewDatabase(t)
	product := newProduct(t, pool, "OBT-0900", true)
	other := newProduct(t, pool, "OBT-0901", false)
	empty := newProduct(t, pool, "OBT-0902", true)
	old := goodsReceipt(line(product, "50", "5000", "C", "2026-11-30"))
	old.Date = time.Date(2026, 6, 1, 0, 0, 0, 0, time.UTC)
	if _, err := receive(pool, old); err != nil {
		t.Fatalf("receive: %v", err)
	}
	mustReceive(t, pool, line(product, "100", "10000", "A", "2026-12-31"), // expires today
		line(product, "20", "2000", "B", "2027-09-30"), line(other, "5", "500", "", ""))
	if _, err := issue(pool, sale(take(product, "7"))); err != nil {
		t.Fatalf("issue: %v", err)
	}

	available := func(date time.Time) (got map[uuid.UUID]string) {
		t.Helper()
		err := db.WithTx(context.Background(), pool, func(ctx context.Context, tx pgx.Tx) error {
			stock, err := app.Available(ctx, tx, ids.DefaultCompanyID, date, []uuid.UUID{product, other, empty})
			got = map[uuid.UUID]string{}
			for id, quantity := range stock {
				got[id] = quantity.StringFixed(4)
			}
			return err
		})
		if err != nil {
			t.Fatalf("available: %v", err)
		}
		return got
	}
	now := available(today)
	if now[product] != "113.0000" || now[other] != "5.0000" || now[empty] != "0.0000" {
		t.Errorf("available today = %v, want 113, 5, and 0", now)
	}
	if next := available(today.AddDate(0, 0, 1)); next[product] != "20.0000" {
		t.Errorf("available tomorrow = %s, want the unexpired 20", next[product])
	}
}
