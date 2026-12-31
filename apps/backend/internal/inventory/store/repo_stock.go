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
