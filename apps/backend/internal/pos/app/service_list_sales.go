package app

import (
	"context"
	"strings"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/platform/pagination"
	"github.com/erwana32/apotekerza/internal/pos/domain"
	"github.com/erwana32/apotekerza/internal/pos/store"
	"github.com/erwana32/apotekerza/internal/pos/store/gen"
)

// ListSalesInput is one page request. Every filter is optional.
type ListSalesInput struct {
	CompanyID uuid.UUID
	Limit     int
	Cursor    string
	Search    string
}

// SalePage is one page plus the cursor for the next one.
type SalePage struct {
	Items      []domain.SaleRecord
	NextCursor *string
}

// ListSales returns one page, newest first.
func (s *Service) ListSales(ctx context.Context, in ListSalesInput) (SalePage, error) {
	params := gen.ListSalesParams{CompanyID: in.CompanyID, PageSize: int32(in.Limit + 1)}
	if in.Cursor != "" {
		decoded, err := pagination.DecodeCursor(in.Cursor)
		if err != nil {
			return SalePage{}, domain.ErrValidation("cursor", "is not valid")
		}
		after, err := uuid.Parse(decoded)
		if err != nil {
			return SalePage{}, domain.ErrValidation("cursor", "is not valid")
		}
		params.AfterID = &after
	}
	if search := strings.TrimSpace(in.Search); search != "" {
		params.Search = &search
	}
	records, err := store.New(s.pool).List(ctx, params)
	if err != nil {
		return SalePage{}, err
	}
	page := SalePage{Items: records}
	if len(records) > in.Limit {
		page.Items = records[:in.Limit]
		cursor := pagination.EncodeCursor(page.Items[in.Limit-1].ID.String())
		page.NextCursor = &cursor
	}
	return page, nil
}
