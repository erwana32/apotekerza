package store

import (
	"context"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/masterdata/store/gen"
	"github.com/erwana32/apotekerza/internal/platform/money"
)

var (
	// ErrUnitNotFound is returned when no product unit matches the lookup.
	ErrUnitNotFound = errors.New("masterdata: product unit not found")
	// ErrUnitNameDuplicate is returned when the product already has a unit with
	// that name (case-insensitively).
	ErrUnitNameDuplicate = errors.New("masterdata: unit name already exists for the product")
	// ErrDuplicateSmallestUnit is returned when the product already has a unit
	// with conversion factor 1.
	ErrDuplicateSmallestUnit = errors.New("masterdata: the product already has a smallest unit")
)

// ListProductUnitsByProductID returns a product's units, smallest first.
func (q *Queries) ListProductUnitsByProductID(ctx context.Context, productID uuid.UUID) ([]domain.ProductUnit, error) {
	rows, err := q.Queries.ListProductUnitsByProductID(ctx, productID)
	if err != nil {
		return nil, fmt.Errorf("store: list units of product %s: %w", productID, err)
	}
	return unitsFromRows(rows), nil
}

// ListProductUnitsByProductIDs returns the units of several products in one
// query, for a product list page.
func (q *Queries) ListProductUnitsByProductIDs(ctx context.Context, productIDs []uuid.UUID) ([]domain.ProductUnit, error) {
	rows, err := q.Queries.ListProductUnitsByProductIDs(ctx, productIDs)
	if err != nil {
		return nil, fmt.Errorf("store: list units of %d products: %w", len(productIDs), err)
	}
	return unitsFromRows(rows), nil
}

// InsertProductUnit adds one unit and maps the unique violations, so the service
// can report which rule broke.
func (q *Queries) InsertProductUnit(ctx context.Context, params gen.InsertProductUnitParams) (domain.ProductUnit, error) {
	row, err := q.Queries.InsertProductUnit(ctx, params)
	if isUniqueViolation(err, "masterdata_product_units_product_id_unit_name_key") {
		return domain.ProductUnit{}, fmt.Errorf("store: %w", ErrUnitNameDuplicate)
	}
	if isUniqueViolation(err, "masterdata_product_units_product_id_smallest_key") {
		return domain.ProductUnit{}, fmt.Errorf("store: %w", ErrDuplicateSmallestUnit)
	}
	if err != nil {
		return domain.ProductUnit{}, fmt.Errorf("store: insert product unit: %w", err)
	}
	return unitFromRow(row), nil
}

// UpdateProductUnit writes one unit and returns the stored row.
func (q *Queries) UpdateProductUnit(ctx context.Context, params gen.UpdateProductUnitParams) (domain.ProductUnit, error) {
	row, err := q.Queries.UpdateProductUnit(ctx, params)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.ProductUnit{}, fmt.Errorf("store: product unit %s: %w", params.ID, ErrUnitNotFound)
	}
	if isUniqueViolation(err, "masterdata_product_units_product_id_unit_name_key") {
		return domain.ProductUnit{}, fmt.Errorf("store: %w", ErrUnitNameDuplicate)
	}
	if isUniqueViolation(err, "masterdata_product_units_product_id_smallest_key") {
		return domain.ProductUnit{}, fmt.Errorf("store: %w", ErrDuplicateSmallestUnit)
	}
	if err != nil {
		return domain.ProductUnit{}, fmt.Errorf("store: update product unit: %w", err)
	}
	return unitFromRow(row), nil
}

// DeleteProductUnit removes one unit row. The service calls it only for a tier
// that is no longer part of the product's unit set.
func (q *Queries) DeleteProductUnit(ctx context.Context, id uuid.UUID) error {
	if err := q.Queries.DeleteProductUnit(ctx, id); err != nil {
		return fmt.Errorf("store: delete product unit %s: %w", id, err)
	}
	return nil
}

// unitsFromRows converts stored unit rows to domain units.
func unitsFromRows(rows []gen.MasterdataProductUnit) []domain.ProductUnit {
	units := make([]domain.ProductUnit, 0, len(rows))
	for _, row := range rows {
		units = append(units, unitFromRow(row))
	}
	return units
}

// unitFromRow converts a stored unit row to the domain type.
func unitFromRow(row gen.MasterdataProductUnit) domain.ProductUnit {
	return domain.ProductUnit{
		ID:               row.ID,
		ProductID:        row.ProductID,
		Name:             row.UnitName,
		ConversionFactor: int(row.ConversionFactor),
		SellingPrice:     money.Money{Decimal: row.SellingPriceAmount},
	}
}
