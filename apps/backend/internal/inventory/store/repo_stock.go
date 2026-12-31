// Package store is the data access of the inventory module.
package store

import (
	"context"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/erwana32/apotekerza/internal/inventory/domain"
	"github.com/erwana32/apotekerza/internal/inventory/store/gen"
	"github.com/erwana32/apotekerza/internal/platform/money"
)

// Queries wraps the sqlc code of the module.
type Queries struct{ *gen.Queries }

// New returns the queries on db, which is the caller's transaction for a movement.
func New(db gen.DBTX) *Queries { return &Queries{gen.New(db)} }

// TracksBatch reads whether the product's stock needs a batch number and expiry.
func (q *Queries) TracksBatch(ctx context.Context, productID uuid.UUID) (bool, error) {
	tracks, err := q.GetProductTracksBatch(ctx, productID)
	if errors.Is(err, pgx.ErrNoRows) {
		return false, domain.ErrProductNotFound
	}
	if err != nil {
		return false, fmt.Errorf("store: get product: %w", err)
	}
	return tracks, nil
}

// DefaultWarehouseID returns the warehouse every movement uses until a screen
// lets the user choose one (ADR-0004).
func (q *Queries) DefaultWarehouseID(ctx context.Context, companyID uuid.UUID) (uuid.UUID, error) {
	id, err := q.GetDefaultWarehouseID(ctx, companyID)
	if errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, domain.ErrWarehouseNotFound
	}
	if err != nil {
		return uuid.Nil, fmt.Errorf("store: get default warehouse: %w", err)
	}
	return id, nil
}

// ProductStock locks the batches of the products and returns what each still
// holds in the warehouse, by product. The lock lasts until the transaction ends.
func (q *Queries) ProductStock(ctx context.Context, companyID, warehouseID uuid.UUID, productIDs []uuid.UUID) (map[uuid.UUID][]domain.BatchStock, error) {
	batches, err := q.LockProductBatches(ctx, gen.LockProductBatchesParams{CompanyID: companyID, ProductIds: productIDs})
	if err != nil {
		return nil, fmt.Errorf("store: lock batches: %w", err)
	}
	batchIDs := make([]uuid.UUID, len(batches))
	for i, b := range batches {
		batchIDs[i] = b.ID
	}
	// A separate statement, run after the locks are held, sees what the issue we
	// waited for has committed (READ COMMITTED).
	sums, err := q.ListBatchStock(ctx, gen.ListBatchStockParams{BatchIds: batchIDs, WarehouseID: warehouseID})
	if err != nil {
		return nil, fmt.Errorf("store: list batch stock: %w", err)
	}
	held := make(map[uuid.UUID]gen.ListBatchStockRow, len(sums))
	for _, row := range sums {
		held[row.BatchID] = row
	}
	stock := make(map[uuid.UUID][]domain.BatchStock, len(productIDs))
	for _, b := range batches {
		stock[b.ProductID] = append(stock[b.ProductID], domain.BatchStock{
			BatchID: b.ID, ExpiryDate: b.ExpiryDate, ReceivedAt: b.CreatedAt, UnitCost: b.BatchUnitCost,
			Quantity: money.Quantity{Decimal: held[b.ID].Quantity},
			Value:    money.Money{Decimal: held[b.ID].ValueAmount},
		})
	}
	return stock, nil
}
