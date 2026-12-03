package store

import (
	"context"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/masterdata/store/gen"
)

var (
	// ErrProductCategoryNotFound is returned when no product category of the company matches the lookup.
	ErrProductCategoryNotFound = errors.New("masterdata: product category not found")
	// ErrProductCategoryNameTaken is returned when another product category of the company already uses
	// the name (case-insensitively).
	ErrProductCategoryNameTaken = errors.New("masterdata: product category name already exists")
)

// productCategoryNameKey is the unique index behind the name rule. Go matches it to turn the
// database error into ErrProductCategoryNameTaken, so an integration test covers it.
const productCategoryNameKey = "ms_product_categories_company_id_lower_name_key"

// GetProductCategoryByID fetches one product category of the company.
func (q *Queries) GetProductCategoryByID(ctx context.Context, id, companyID uuid.UUID) (domain.ProductCategory, error) {
	row, err := q.Queries.GetProductCategoryByID(ctx, gen.GetProductCategoryByIDParams{ID: id, CompanyID: companyID})
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.ProductCategory{}, fmt.Errorf("store: product category %s: %w", id, ErrProductCategoryNotFound)
	}
	if err != nil {
		return domain.ProductCategory{}, fmt.Errorf("store: get product category by id: %w", err)
	}
	return productCategoryFromRow(row.MsProductCategory, row.CreatedByName, row.UpdatedByName), nil
}

// ListProductCategories returns one page ordered by name. The caller passes PageSize one
// larger than the page it shows, and AfterName and AfterID of the last row of
// the previous page for the next one.
func (q *Queries) ListProductCategories(ctx context.Context, params gen.ListProductCategoriesParams) ([]domain.ProductCategory, error) {
	rows, err := q.Queries.ListProductCategories(ctx, params)
	if err != nil {
		return nil, fmt.Errorf("store: list product categorys: %w", err)
	}
	items := make([]domain.ProductCategory, 0, len(rows))
	for _, row := range rows {
		items = append(items, productCategoryFromRow(row.MsProductCategory, row.CreatedByName, row.UpdatedByName))
	}
	return items, nil
}

// InsertProductCategory creates an product category and maps a duplicate name to ErrProductCategoryNameTaken.
func (q *Queries) InsertProductCategory(ctx context.Context, params gen.InsertProductCategoryParams) (domain.ProductCategory, error) {
	row, err := q.Queries.InsertProductCategory(ctx, params)
	if isUniqueViolation(err, productCategoryNameKey) {
		return domain.ProductCategory{}, fmt.Errorf("store: %w", ErrProductCategoryNameTaken)
	}
	if err != nil {
		return domain.ProductCategory{}, fmt.Errorf("store: insert product category: %w", err)
	}
	return productCategoryFromRow(row, nil, nil), nil
}

// UpdateProductCategory writes the name and the active flag and returns the stored row.
func (q *Queries) UpdateProductCategory(ctx context.Context, params gen.UpdateProductCategoryParams) (domain.ProductCategory, error) {
	row, err := q.Queries.UpdateProductCategory(ctx, params)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.ProductCategory{}, fmt.Errorf("store: product category %s: %w", params.ID, ErrProductCategoryNotFound)
	}
	if isUniqueViolation(err, productCategoryNameKey) {
		return domain.ProductCategory{}, fmt.Errorf("store: %w", ErrProductCategoryNameTaken)
	}
	if err != nil {
		return domain.ProductCategory{}, fmt.Errorf("store: update product category: %w", err)
	}
	return productCategoryFromRow(row, nil, nil), nil
}

// productCategoryFromRow converts a stored category row to the domain type.
func productCategoryFromRow(row gen.MsProductCategory, createdByName, updatedByName *string) domain.ProductCategory {
	return domain.ProductCategory{MasterRecord: masterRecordFromRow(
		row.ID, row.CompanyID, row.Name, row.IsActive,
		row.CreatedAt, row.CreatedBy, createdByName,
		row.UpdatedAt, row.UpdatedBy, updatedByName,
	)}
}
