// Package store is the persistence layer of module masterdata.
//
// repo_*.go files wrap the sqlc-generated code in gen/, which is never edited by
// hand. Queries live in queries/query_<entity>.sql and are regenerated with
// `make gen`. A repository maps a row to the module's domain type on the way
// out, so the services never depend on the generated shapes; on the way in the
// caller passes the generated parameter struct.
package store

import (
	"context"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/shopspring/decimal"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/masterdata/store/gen"
	"github.com/erwana32/apotekerza/internal/platform/money"
)

var (
	// ErrProductNotFound is returned when no product matches the lookup.
	ErrProductNotFound = errors.New("masterdata: product not found")
	// ErrProductCodeTaken is returned when the SKU already exists.
	ErrProductCodeTaken = errors.New("masterdata: product code already exists")
	// ErrBarcodeTaken is returned when another product already uses the
	// barcode.
	ErrBarcodeTaken = errors.New("masterdata: barcode already used by another product")
)

// Queries exposes the masterdata queries. A service passes either the pool or a
// transaction, so one use case can span several modules (ADR-0001).
type Queries struct {
	*gen.Queries
}

// New wraps a pgx connection (pool or transaction) for masterdata queries.
func New(db gen.DBTX) *Queries {
	return &Queries{Queries: gen.New(db)}
}

// GetProductByID fetches a product. A missing row is ErrProductNotFound rather
// than an empty value the caller might misread.
func (q *Queries) GetProductByID(ctx context.Context, id uuid.UUID) (domain.Product, error) {
	row, err := q.Queries.GetProductByID(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Product{}, fmt.Errorf("store: product %s: %w", id, ErrProductNotFound)
	}
	if err != nil {
		return domain.Product{}, fmt.Errorf("store: get product by id: %w", err)
	}
	return productFromRow(row.MsProduct, row.CreatedByName, row.UpdatedByName, row.RackName), nil
}

// LockProduct locks the product's row until the transaction ends. A change takes
// it before it reads anything.
func (q *Queries) LockProduct(ctx context.Context, id uuid.UUID) error {
	_, err := q.LockProductForUpdate(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return fmt.Errorf("store: product %s: %w", id, ErrProductNotFound)
	}
	if err != nil {
		return fmt.Errorf("store: lock product: %w", err)
	}
	return nil
}

// ListedProduct is a product of a list page with the values it was sorted by, as
// the database computed them, so the next page's cursor compares like with like.
type ListedProduct struct {
	domain.Product
	SortText   string
	SortNumber decimal.Decimal
}

// ListProducts returns one page of products in the requested order (by code when
// Sort is empty). The caller passes PageSize one larger than the page it shows,
// to learn whether another page exists, and the After values (the sort values and
// code of the previous page's last row) for the next page.
func (q *Queries) ListProducts(ctx context.Context, params gen.ListProductsParams) ([]ListedProduct, error) {
	rows, err := q.Queries.ListProducts(ctx, params)
	if err != nil {
		return nil, fmt.Errorf("store: list products: %w", err)
	}
	products := make([]ListedProduct, 0, len(rows))
	for _, row := range rows {
		products = append(products, ListedProduct{
			Product:    productFromRow(row.MsProduct, row.CreatedByName, row.UpdatedByName, row.RackName),
			SortText:   row.KeyText,
			SortNumber: row.KeyNumber,
		})
	}
	return products, nil
}

// InsertProduct creates a product and maps a duplicate code to
// ErrProductCodeTaken.
func (q *Queries) InsertProduct(ctx context.Context, params gen.InsertProductParams) (domain.Product, error) {
	row, err := q.Queries.InsertProduct(ctx, params)
	if isUniqueViolation(err, "ms_products_code_key") {
		return domain.Product{}, fmt.Errorf("store: %w", ErrProductCodeTaken)
	}
	if isUniqueViolation(err, "ms_products_barcode_key") {
		return domain.Product{}, fmt.Errorf("store: %w", ErrBarcodeTaken)
	}
	if err != nil {
		return domain.Product{}, fmt.Errorf("store: insert product: %w", err)
	}
	return productFromRow(row, nil, nil, nil), nil
}

// UpdateProduct writes every editable column and returns the stored row. A
// missing product is ErrProductNotFound.
func (q *Queries) UpdateProduct(ctx context.Context, params gen.UpdateProductParams) (domain.Product, error) {
	row, err := q.Queries.UpdateProduct(ctx, params)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Product{}, fmt.Errorf("store: product %s: %w", params.ID, ErrProductNotFound)
	}
	if isUniqueViolation(err, "ms_products_code_key") {
		return domain.Product{}, fmt.Errorf("store: %w", ErrProductCodeTaken)
	}
	if isUniqueViolation(err, "ms_products_barcode_key") {
		return domain.Product{}, fmt.Errorf("store: %w", ErrBarcodeTaken)
	}
	if err != nil {
		return domain.Product{}, fmt.Errorf("store: update product: %w", err)
	}
	return productFromRow(row, nil, nil, nil), nil
}

// ProductHasStockMovements reports whether the product already has stock
// movements. The service uses it to lock the smallest unit: stock and cost are
// kept in that unit, so changing it would make old movements ambiguous.
func (q *Queries) ProductHasStockMovements(ctx context.Context, productID uuid.UUID) (bool, error) {
	has, err := q.Queries.ProductHasStockMovements(ctx, productID)
	if err != nil {
		return false, fmt.Errorf("store: check stock movements of product %s: %w", productID, err)
	}
	return has, nil
}

// productFromRow converts a stored row to the domain type. Numeric columns are
// exact decimals; a NULL amount stays nil. The actor display names are empty on
// a write: the service fills them from the session that performed the change.
func productFromRow(row gen.MsProduct, createdByName, updatedByName, rackName *string) domain.Product {
	var rack *domain.RackRef
	if row.RackID != nil {
		rack = &domain.RackRef{ID: *row.RackID}
		if rackName != nil {
			rack.Name = *rackName
		}
	}
	return domain.Product{
		ID:                   row.ID,
		Code:                 row.Code,
		Name:                 row.Name,
		Manufacturer:         row.Manufacturer,
		ProductType:          domain.ProductType(row.ProductType),
		DrugClass:            drugClassFromRow(row.DrugClass),
		RequiresPrescription: row.RequiresPrescription,
		TracksBatch:          row.TracksBatch,
		Barcode:              row.Barcode,
		TaxRuleID:            row.TaxRuleID,
		ReferenceCost:        money.Money{Decimal: row.ReferenceCostAmount},
		HET:                  moneyFromRow(row.HetAmount),
		MinStock:             quantityFromRow(row.MinStock),
		MaxStock:             quantityFromRow(row.MaxStock),
		BuyPeriodDays:        int(row.BuyPeriodDays),
		ActiveIngredient:     row.ActiveIngredient,
		DosageForm:           row.DosageForm,
		Rack:                 rack,
		IsSold:               row.IsSold,
		RegistrationNumber:   row.RegistrationNumber,
		Indication:           row.Indication,
		Notes:                row.Notes,
		CreatedAt:            row.CreatedAt,
		CreatedBy:            userRefFromRow(row.CreatedBy, createdByName),
		UpdatedAt:            row.UpdatedAt,
		UpdatedBy:            userRefFromRow(row.UpdatedBy, updatedByName),
	}
}

// drugClassFromRow converts the stored text to the domain type, keeping NULL.
func drugClassFromRow(value *string) *domain.DrugClass {
	if value == nil {
		return nil
	}
	class := domain.DrugClass(*value)
	return &class
}

// moneyFromRow converts a nullable numeric amount to Money.
func moneyFromRow(value *decimal.Decimal) *money.Money {
	if value == nil {
		return nil
	}
	amount := money.Money{Decimal: *value}
	return &amount
}

// quantityFromRow converts a nullable numeric quantity to Quantity.
func quantityFromRow(value *decimal.Decimal) *money.Quantity {
	if value == nil {
		return nil
	}
	quantity := money.Quantity{Decimal: *value}
	return &quantity
}

// isUniqueViolation reports whether err violates the named unique constraint.
func isUniqueViolation(err error, constraint string) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505" && pgErr.ConstraintName == constraint
}
