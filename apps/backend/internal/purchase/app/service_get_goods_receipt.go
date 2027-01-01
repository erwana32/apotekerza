package app

import (
	"context"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/purchase/domain"
	"github.com/erwana32/apotekerza/internal/purchase/store"
)

// GetGoodsReceipt returns one receipt of the company with its lines. Its lines
// never change and a cancellation changes the header in one row, so no
// transaction is needed.
func (s *Service) GetGoodsReceipt(ctx context.Context, companyID, receiptID uuid.UUID) (domain.ReceiptRecord, error) {
	return store.New(s.pool).Receipt(ctx, companyID, receiptID)
}
