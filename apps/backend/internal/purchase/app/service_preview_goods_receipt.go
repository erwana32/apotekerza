package app

import (
	"context"
	"fmt"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/purchase/domain"
	"github.com/erwana32/apotekerza/internal/purchase/store"
)

// PreviewGoodsReceipt computes the money of a receipt that is still being typed,
// with the same rules ReceiveGoods stores. It writes nothing; only the products,
// quantities, prices, discounts, and PPN of the input are read.
func (s *Service) PreviewGoodsReceipt(ctx context.Context, input domain.GoodsReceipt) (domain.Pricing, error) {
	if err := input.ValidatePricing(); err != nil {
		return domain.Pricing{}, err
	}
	productIDs := make([]uuid.UUID, len(input.Lines))
	for i, line := range input.Lines {
		productIDs[i] = line.ProductID
	}
	products, _, taxRules, err := store.New(s.pool).Units(ctx, productIDs)
	if err != nil {
		return domain.Pricing{}, fmt.Errorf("purchase: preview goods receipt: %w", err)
	}
	if err := domain.CheckProducts(input.Lines, products); err != nil {
		return domain.Pricing{}, err
	}
	return input.Price(taxRules)
}
