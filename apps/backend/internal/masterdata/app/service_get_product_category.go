package app

import (
	"context"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/masterdata/store"
	"github.com/erwana32/apotekerza/internal/masterdata/store/gen"
)

// GetProductCategory returns one entry of the company's master.
func (s *Service) GetProductCategory(ctx context.Context, companyID, entryID uuid.UUID) (domain.ProductCategory, error) {
	entry, err := store.New(s.pool).GetProductCategoryByID(ctx, entryID, companyID)
	if err != nil {
		return domain.ProductCategory{}, asDomainError(productCategoryStoreError(err))
	}
	return entry, nil
}

// ProductCategoryPage is one page of entries plus the cursor for the next page.
type ProductCategoryPage struct {
	Items      []domain.ProductCategory
	NextCursor *string
}

// ListProductCategories returns one page of the company's master ordered by name,
// case-insensitively, keyset-paginated on (lower(name), id).
func (s *Service) ListProductCategories(ctx context.Context, companyID uuid.UUID, in ListMastersInput) (ProductCategoryPage, error) {
	afterName, afterID, search, pageSize, err := masterListQuery(in)
	if err != nil {
		return ProductCategoryPage{}, err
	}

	rows, err := store.New(s.pool).ListProductCategories(ctx, gen.ListProductCategoriesParams{
		CompanyID: companyID,
		Search:    search,
		IsActive:  in.IsActive,
		AfterName: afterName,
		AfterID:   afterID,
		PageSize:  pageSize,
	})
	if err != nil {
		return ProductCategoryPage{}, asDomainError(err)
	}

	page := ProductCategoryPage{}
	if len(rows) > in.Limit {
		rows = rows[:in.Limit]
		last := rows[len(rows)-1]
		cursor, err := encodeMasterCursor(last.Name, last.ID)
		if err != nil {
			return ProductCategoryPage{}, asDomainError(err)
		}
		page.NextCursor = &cursor
	}
	page.Items = rows
	return page, nil
}
