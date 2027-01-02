package app

import (
	"context"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/pos/domain"
	"github.com/erwana32/apotekerza/internal/pos/store"
)

// GetSale returns one sale of the company with its lines. A posted sale never
// changes, so no transaction is needed.
func (s *Service) GetSale(ctx context.Context, companyID, saleID uuid.UUID) (domain.SaleRecord, error) {
	return store.New(s.pool).Sale(ctx, companyID, saleID)
}
