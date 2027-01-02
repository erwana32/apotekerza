// Package app holds the pos use cases. One use case per service_*.go file; each
// owns its transaction boundary.
package app

import (
	"context"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/erwana32/apotekerza/internal/platform/clock"
	"github.com/erwana32/apotekerza/internal/platform/money"
	"github.com/erwana32/apotekerza/internal/pos/domain"
	"github.com/erwana32/apotekerza/internal/pos/store/gen"
)

// Service holds the dependencies every pos use case shares.
type Service struct {
	pool  *pgxpool.Pool
	audit AuditRecorder
	clock clock.Clock
}

// NewService builds the pos service.
func NewService(pool *pgxpool.Pool, audit AuditRecorder, clk clock.Clock) *Service {
	return &Service{pool: pool, audit: audit, clock: clk}
}

// Actor is who performs a change, and for which company.
type Actor struct {
	UserID    uuid.UUID
	CompanyID uuid.UUID
}

// userID returns the actor's id, or nil for a system action.
func (a Actor) userID() *uuid.UUID {
	if a.UserID == uuid.Nil {
		return nil
	}
	return &a.UserID
}

// AuditEvent is one audit entry handed to the identity module.
type AuditEvent struct {
	CompanyID   uuid.UUID
	ActorUserID *uuid.UUID
	Action      string
	Entity      string
	EntityID    *uuid.UUID
	Changes     map[string]any
}

// AuditRecorder writes an audit entry in the caller's transaction. The
// composition root implements it with identity, which pos does not import.
type AuditRecorder interface {
	RecordAuditTx(ctx context.Context, tx pgx.Tx, event AuditEvent) error
}

// saleUnit is a unit of a product as it is sold now.
type saleUnit struct {
	factor   int
	price    money.Money
	baseName string
}

// unitsOf reads the units of the products, keyed by product and unit.
func unitsOf(ctx context.Context, queries *gen.Queries, productIDs []uuid.UUID) (map[[2]uuid.UUID]saleUnit, error) {
	rows, err := queries.ListSaleUnits(ctx, productIDs)
	if err != nil {
		return nil, fmt.Errorf("list units: %w", err)
	}
	baseNames := map[uuid.UUID]string{}
	for _, row := range rows {
		if row.ConversionFactor == 1 {
			baseNames[row.ProductID] = row.Name
		}
	}
	units := make(map[[2]uuid.UUID]saleUnit, len(rows))
	for _, row := range rows {
		units[[2]uuid.UUID{row.ProductID, row.UnitID}] = saleUnit{
			factor: int(row.ConversionFactor), price: money.Money{Decimal: row.SellingPriceAmount}, baseName: baseNames[row.ProductID],
		}
	}
	return units, nil
}

// priceLines prices the lines with the units' selling prices.
func priceLines(lines []domain.LineInput, units map[[2]uuid.UUID]saleUnit) (domain.Pricing, error) {
	priced := make([]domain.PriceLine, len(lines))
	for i, line := range lines {
		unit, found := units[[2]uuid.UUID{line.ProductID, line.UnitID}]
		if !found {
			return domain.Pricing{}, domain.ErrValidation(fmt.Sprintf("lines[%d].unitId", i), "is not a unit of the product")
		}
		priced[i] = domain.PriceLine{Quantity: line.Quantity, UnitPrice: unit.price}
	}
	return domain.PriceSale(priced)
}
