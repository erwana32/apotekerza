// Package store is the data access of the inventory module.
package store

import (
	"context"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/shopspring/decimal"

	"github.com/erwana32/apotekerza/internal/inventory/domain"
	"github.com/erwana32/apotekerza/internal/inventory/store/gen"
	"github.com/erwana32/apotekerza/internal/platform/money"
)

// Queries wraps the sqlc code of the module.
type Queries struct{ *gen.Queries }

// New returns the queries on db, which is the caller's transaction for a movement.
func New(db gen.DBTX) *Queries { return &Queries{gen.New(db)} }

// Products locks the products and returns, for each, whether its stock needs a
// batch number and expiry. A product that does not exist is ErrProductNotFound.
func (q *Queries) Products(ctx context.Context, productIDs []uuid.UUID) (map[uuid.UUID]bool, error) {
	rows, err := q.LockProducts(ctx, productIDs)
	if err != nil {
		return nil, fmt.Errorf("store: lock products: %w", err)
	}
	tracks := make(map[uuid.UUID]bool, len(rows))
	for _, row := range rows {
		tracks[row.ID] = row.TracksBatch
	}
	for _, id := range productIDs {
		if _, found := tracks[id]; !found {
			return nil, domain.ErrProductNotFound
		}
	}
	return tracks, nil
}

// ActiveWarehouseID returns the warehouse if the company has it and it is in use.
func (q *Queries) ActiveWarehouseID(ctx context.Context, companyID, warehouseID uuid.UUID) (uuid.UUID, error) {
	id, err := q.GetActiveWarehouseID(ctx, gen.GetActiveWarehouseIDParams{ID: warehouseID, CompanyID: companyID})
	if errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, domain.ErrWarehouseNotFound
	}
	if err != nil {
		return uuid.Nil, fmt.Errorf("store: get warehouse: %w", err)
	}
	return id, nil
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
	sums, err := q.ListBatchStock(ctx, gen.ListBatchStockParams{CompanyID: companyID, WarehouseID: warehouseID, BatchIds: batchIDs})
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

// UnlockedStock returns what each batch of the products holds in the warehouse,
// by product, without locking anything.
func (q *Queries) UnlockedStock(ctx context.Context, companyID, warehouseID uuid.UUID, productIDs []uuid.UUID) (map[uuid.UUID][]domain.BatchStock, error) {
	batches, err := q.ListProductBatches(ctx, gen.ListProductBatchesParams{CompanyID: companyID, ProductIds: productIDs})
	if err != nil {
		return nil, fmt.Errorf("store: list batches: %w", err)
	}
	batchIDs := make([]uuid.UUID, len(batches))
	for i, b := range batches {
		batchIDs[i] = b.ID
	}
	sums, err := q.ListBatchStock(ctx, gen.ListBatchStockParams{CompanyID: companyID, WarehouseID: warehouseID, BatchIds: batchIDs})
	if err != nil {
		return nil, fmt.Errorf("store: list batch stock: %w", err)
	}
	held := make(map[uuid.UUID]decimal.Decimal, len(sums))
	for _, row := range sums {
		held[row.BatchID] = row.Quantity
	}
	stock := make(map[uuid.UUID][]domain.BatchStock, len(productIDs))
	for _, b := range batches {
		stock[b.ProductID] = append(stock[b.ProductID], domain.BatchStock{
			BatchID: b.ID, ExpiryDate: b.ExpiryDate, Quantity: money.Quantity{Decimal: held[b.ID]},
		})
	}
	return stock, nil
}
