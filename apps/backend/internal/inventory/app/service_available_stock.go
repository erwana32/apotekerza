package app

import (
	"context"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/erwana32/apotekerza/internal/inventory/domain"
	"github.com/erwana32/apotekerza/internal/inventory/store"
	"github.com/erwana32/apotekerza/internal/platform/money"
)

// Available returns, for each product, how much an issue dated date (a calendar
// date in Asia/Jakarta) could take from the company's default warehouse, in the
// smallest unit. It locks nothing: the figure informs a screen, and only
// ReserveAndIssue decides.
func Available(ctx context.Context, tx pgx.Tx, companyID uuid.UUID, date time.Time, productIDs []uuid.UUID) (map[uuid.UUID]money.Quantity, error) {
	queries := store.New(tx)
	warehouseID, err := queries.DefaultWarehouseID(ctx, companyID)
	if err != nil {
		return nil, fmt.Errorf("inventory: available stock: %w", err)
	}
	stock, err := queries.UnlockedStock(ctx, companyID, warehouseID, productIDs)
	if err != nil {
		return nil, fmt.Errorf("inventory: available stock: %w", err)
	}
	available := make(map[uuid.UUID]money.Quantity, len(productIDs))
	for _, id := range productIDs {
		available[id] = domain.Sellable(stock[id], date)
	}
	return available, nil
}
