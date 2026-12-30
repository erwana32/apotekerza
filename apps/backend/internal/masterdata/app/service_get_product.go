package app

import (
	"context"
	"strings"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/masterdata/store"
	"github.com/erwana32/apotekerza/internal/masterdata/store/gen"
	"github.com/erwana32/apotekerza/internal/platform/pagination"
)

// GetProduct returns one product with its units (smallest first, names read from
// the unit master) and its categories (ordered by name).
func (s *Service) GetProduct(ctx context.Context, productID uuid.UUID) (domain.Product, error) {
	queries := store.New(s.pool)
	product, err := queries.GetProductByID(ctx, productID)
	if err != nil {
		return domain.Product{}, asDomainError(productStoreError(err))
	}
	product.Units, err = queries.ListProductUnitsByProductID(ctx, productID)
	if err != nil {
		return domain.Product{}, asDomainError(err)
	}
	product.Categories, err = queries.ListProductCategoryRefs(ctx, productID)
	if err != nil {
		return domain.Product{}, asDomainError(err)
	}
	return product, nil
}

// ListProductsInput is one page request of the product list. Every filter is
// optional; nil means "no filter".
type ListProductsInput struct {
	Limit       int
	Cursor      string
	Search      string
	ProductType *domain.ProductType
	DrugClass   *domain.DrugClass
	IsSold      *bool
	// CategoryID keeps only the products that have this category.
	CategoryID *uuid.UUID
	// RackID keeps only the products that have this rack.
	RackID *uuid.UUID
}

// ProductPage is one page of products plus the cursor for the next page.
type ProductPage struct {
	Items      []domain.Product
	NextCursor *string
}

// ListProducts returns one page ordered by SKU, keyset-paginated on the code, so
// a page stays correct while products are inserted. The units of every product
// on the page are loaded in one extra query, not one query per product.
func (s *Service) ListProducts(ctx context.Context, in ListProductsInput) (ProductPage, error) {
	if in.ProductType != nil && !in.ProductType.IsValid() {
		return ProductPage{}, domain.ErrValidation("productType", "is not a known product type")
	}
	if in.DrugClass != nil && !in.DrugClass.IsValid() {
		return ProductPage{}, domain.ErrValidation("drugClass", "is not a known drug class")
	}

	var afterCode *string
	if in.Cursor != "" {
		decoded, err := pagination.DecodeCursor(in.Cursor)
		if err != nil {
			return ProductPage{}, domain.ErrValidation("cursor", "is not valid")
		}
		afterCode = &decoded
	}
	var search *string
	if strings.TrimSpace(in.Search) != "" {
		value := strings.TrimSpace(in.Search)
		search = &value
	}

	queries := store.New(s.pool)
	rows, err := queries.ListProducts(ctx, gen.ListProductsParams{
		Search:      search,
		ProductType: productTypeText(in.ProductType),
		DrugClass:   drugClassText(in.DrugClass),
		IsSold:      in.IsSold,
		CategoryID:  in.CategoryID,
		RackID:      in.RackID,
		AfterCode:   afterCode,
		PageSize:    int32(in.Limit + 1),
	})
	if err != nil {
		return ProductPage{}, asDomainError(err)
	}

	page := ProductPage{}
	if len(rows) > in.Limit {
		rows = rows[:in.Limit]
		cursor := pagination.EncodeCursor(rows[len(rows)-1].Code)
		page.NextCursor = &cursor
	}
	if len(rows) == 0 {
		return page, nil
	}

	productIDs := make([]uuid.UUID, 0, len(rows))
	for _, row := range rows {
		productIDs = append(productIDs, row.ID)
	}
	units, err := queries.ListProductUnitsByProductIDs(ctx, productIDs)
	if err != nil {
		return ProductPage{}, asDomainError(err)
	}
	categoriesByProduct, err := queries.ListProductCategoryRefsByProductIDs(ctx, productIDs)
	if err != nil {
		return ProductPage{}, asDomainError(err)
	}
	unitsByProduct := make(map[uuid.UUID][]domain.ProductUnit, len(rows))
	for _, unit := range units {
		unitsByProduct[unit.ProductID] = append(unitsByProduct[unit.ProductID], unit)
	}

	page.Items = make([]domain.Product, 0, len(rows))
	for _, row := range rows {
		row.Units = unitsByProduct[row.ID]
		row.Categories = categoriesByProduct[row.ID]
		page.Items = append(page.Items, row)
	}
	return page, nil
}

// GetUnitConversion returns how many smallest units one unit of the product
// contains, e.g. 10 for a strip of 10 tablets. Other modules use it to convert a
// quantity before they store it in the smallest unit.
func (s *Service) GetUnitConversion(ctx context.Context, productID uuid.UUID, unitName string) (int, error) {
	product, err := s.GetProduct(ctx, productID)
	if err != nil {
		return 0, err
	}
	name := strings.TrimSpace(unitName)
	for _, unit := range product.Units {
		if strings.EqualFold(unit.Name, name) {
			return unit.ConversionFactor, nil
		}
	}
	return 0, domain.ErrValidation("unitName", "product has no unit named "+name)
}

// productTypeText converts the optional domain type to the optional column.
func productTypeText(productType *domain.ProductType) *string {
	if productType == nil {
		return nil
	}
	value := string(*productType)
	return &value
}
