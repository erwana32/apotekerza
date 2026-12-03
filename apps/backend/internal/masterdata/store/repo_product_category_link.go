package store

import (
	"context"
	"fmt"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/masterdata/store/gen"
)

// ListProductCategoryRefsByProductIDs returns the categories of several products
// in one query, grouped by product and ordered by name. The name is the current
// name of the category, so a rename shows at once.
func (q *Queries) ListProductCategoryRefsByProductIDs(ctx context.Context, productIDs []uuid.UUID) (map[uuid.UUID][]domain.CategoryRef, error) {
	rows, err := q.Queries.ListProductCategoryRefsByProductIDs(ctx, productIDs)
	if err != nil {
		return nil, fmt.Errorf("store: list categories of %d products: %w", len(productIDs), err)
	}
	byProduct := make(map[uuid.UUID][]domain.CategoryRef, len(productIDs))
	for _, row := range rows {
		byProduct[row.ProductID] = append(byProduct[row.ProductID], domain.CategoryRef{
			ID:   row.CategoryID,
			Name: row.CategoryName,
		})
	}
	return byProduct, nil
}

// ListProductCategoryRefs returns the categories of one product.
func (q *Queries) ListProductCategoryRefs(ctx context.Context, productID uuid.UUID) ([]domain.CategoryRef, error) {
	byProduct, err := q.ListProductCategoryRefsByProductIDs(ctx, []uuid.UUID{productID})
	if err != nil {
		return nil, err
	}
	return byProduct[productID], nil
}

// ReplaceProductCategories makes the stored links of a product equal to
// categoryIDs: it removes every link and inserts the new set. The service calls
// it inside the product's transaction, so a failure leaves the old set.
func (q *Queries) ReplaceProductCategories(ctx context.Context, productID uuid.UUID, categoryIDs []uuid.UUID) error {
	if err := q.DeleteProductCategoryLinks(ctx, productID); err != nil {
		return fmt.Errorf("store: remove categories of product %s: %w", productID, err)
	}
	for _, categoryID := range categoryIDs {
		err := q.InsertProductCategoryLink(ctx, gen.InsertProductCategoryLinkParams{
			ProductID:  productID,
			CategoryID: categoryID,
		})
		if err != nil {
			return fmt.Errorf("store: link product %s to category %s: %w", productID, categoryID, err)
		}
	}
	return nil
}

// ProductCategoriesForCheck returns the categories of the company among ids. An
// id missing from the result is unknown or belongs to another company.
func (q *Queries) ProductCategoriesForCheck(ctx context.Context, companyID uuid.UUID, categoryIDs []uuid.UUID) ([]domain.MasterRef, error) {
	rows, err := q.ListProductCategoriesForCheck(ctx, gen.ListProductCategoriesForCheckParams{
		CompanyID: companyID,
		Ids:       categoryIDs,
	})
	if err != nil {
		return nil, fmt.Errorf("store: check categories: %w", err)
	}
	refs := make([]domain.MasterRef, 0, len(rows))
	for _, row := range rows {
		refs = append(refs, domain.MasterRef{ID: row.ID, Name: row.Name, IsActive: row.IsActive})
	}
	return refs, nil
}

// UnitsForCheck returns the units of the company among ids. An id missing from
// the result is unknown or belongs to another company.
func (q *Queries) UnitsForCheck(ctx context.Context, companyID uuid.UUID, unitIDs []uuid.UUID) ([]domain.MasterRef, error) {
	rows, err := q.ListUnitsForCheck(ctx, gen.ListUnitsForCheckParams{
		CompanyID: companyID,
		Ids:       unitIDs,
	})
	if err != nil {
		return nil, fmt.Errorf("store: check units: %w", err)
	}
	refs := make([]domain.MasterRef, 0, len(rows))
	for _, row := range rows {
		refs = append(refs, domain.MasterRef{ID: row.ID, Name: row.Name, IsActive: row.IsActive})
	}
	return refs, nil
}
