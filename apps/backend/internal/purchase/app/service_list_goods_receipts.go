package app

import (
	"context"
	"strings"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/platform/pagination"
	"github.com/erwana32/apotekerza/internal/purchase/domain"
	"github.com/erwana32/apotekerza/internal/purchase/store"
	"github.com/erwana32/apotekerza/internal/purchase/store/gen"
)

// ListGoodsReceiptsInput is one page request. Every filter is optional.
type ListGoodsReceiptsInput struct {
	CompanyID  uuid.UUID
	Limit      int
	Cursor     string
	Search     string
	SupplierID *uuid.UUID
}

// GoodsReceiptPage is one page plus the cursor for the next one.
type GoodsReceiptPage struct {
	Items      []domain.ReceiptRecord
	NextCursor *string
}

// ListGoodsReceipts returns one page, newest first.
func (s *Service) ListGoodsReceipts(ctx context.Context, in ListGoodsReceiptsInput) (GoodsReceiptPage, error) {
	params := gen.ListGoodsReceiptsParams{
		CompanyID: in.CompanyID, SupplierID: in.SupplierID, PageSize: int32(in.Limit + 1),
	}
	if in.Cursor != "" {
		decoded, err := pagination.DecodeCursor(in.Cursor)
		if err != nil {
			return GoodsReceiptPage{}, domain.ErrValidation("cursor", "is not valid")
		}
		after, err := uuid.Parse(decoded)
		if err != nil {
			return GoodsReceiptPage{}, domain.ErrValidation("cursor", "is not valid")
		}
		params.AfterID = &after
	}
	if search := strings.TrimSpace(in.Search); search != "" {
		params.Search = &search
	}
	records, err := store.New(s.pool).List(ctx, params)
	if err != nil {
		return GoodsReceiptPage{}, err
	}
	page := GoodsReceiptPage{Items: records}
	if len(records) > in.Limit {
		page.Items = records[:in.Limit]
		cursor := pagination.EncodeCursor(page.Items[in.Limit-1].ID.String())
		page.NextCursor = &cursor
	}
	return page, nil
}
