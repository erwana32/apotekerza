package app

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"github.com/shopspring/decimal"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/masterdata/store"
	"github.com/erwana32/apotekerza/internal/masterdata/store/gen"
	"github.com/erwana32/apotekerza/internal/platform/money"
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
	// Sort is empty for the default (by SKU); Descending reverses it.
	Sort       ProductSort
	Descending bool
	// The price ranges are inclusive. The selling price is the smallest unit's.
	MinSellingPrice  *money.Money
	MaxSellingPrice  *money.Money
	MinReferenceCost *money.Money
	MaxReferenceCost *money.Money
}

// ProductPage is one page of products plus the cursor for the next page.
type ProductPage struct {
	Items      []domain.Product
	NextCursor *string
}

// ProductSort is the column a product list is ordered by.
type ProductSort string

// The sort columns of api/openapi.yaml.
const (
	SortByCode          ProductSort = "code"
	SortByName          ProductSort = "name"
	SortBySellingPrice  ProductSort = "sellingPrice"
	SortByReferenceCost ProductSort = "referenceCost"
)

func (s ProductSort) isValid() bool {
	switch s {
	case SortByCode, SortByName, SortBySellingPrice, SortByReferenceCost:
		return true
	}
	return false
}

// productKeyset is the cursor of the product list: the order that produced it and
// the sort values and SKU of the last row. It is JSON before base64.
type productKeyset struct {
	Sort       ProductSort     `json:"s"`
	Descending bool            `json:"d"`
	Text       string          `json:"t"`
	Number     decimal.Decimal `json:"n"`
	Code       string          `json:"c"`
}

func encodeProductCursor(key productKeyset) (string, error) {
	raw, err := json.Marshal(key)
	if err != nil {
		return "", fmt.Errorf("masterdata: encode product cursor: %w", err)
	}
	return pagination.EncodeCursor(string(raw)), nil
}

// decodeProductCursor rejects a cursor of another order: its values would not
// mean a position in this one.
func decodeProductCursor(cursor string, sort ProductSort, descending bool) (productKeyset, error) {
	invalid := domain.ErrValidation("cursor", "is not valid")
	decoded, err := pagination.DecodeCursor(cursor)
	if err != nil {
		return productKeyset{}, invalid
	}
	var key productKeyset
	if err := json.Unmarshal([]byte(decoded), &key); err != nil {
		return productKeyset{}, invalid
	}
	if key.Code == "" || key.Sort != sort || key.Descending != descending {
		return productKeyset{}, invalid
	}
	return key, nil
}

// checkRange rejects a minimum above its maximum.
func checkRange(field string, minimum, maximum *money.Money) error {
	if minimum != nil && maximum != nil && minimum.GreaterThan(maximum.Decimal) {
		return domain.ErrValidation(field, "is above the maximum")
	}
	return nil
}

// ListProducts returns one page in the requested order (by SKU by default, ties
// always broken by SKU), keyset-paginated, so a page stays correct while
// products are inserted. The units of every product
// on the page are loaded in one extra query, not one query per product.
func (s *Service) ListProducts(ctx context.Context, in ListProductsInput) (ProductPage, error) {
	if in.ProductType != nil && !in.ProductType.IsValid() {
		return ProductPage{}, domain.ErrValidation("productType", "is not a known product type")
	}
	if in.DrugClass != nil && !in.DrugClass.IsValid() {
		return ProductPage{}, domain.ErrValidation("drugClass", "is not a known drug class")
	}

	sort := in.Sort
	if sort == "" {
		sort = SortByCode
	}
	if !sort.isValid() {
		return ProductPage{}, domain.ErrValidation("sort", "is not a sortable column")
	}
	if err := checkRange("minSellingPrice", in.MinSellingPrice, in.MaxSellingPrice); err != nil {
		return ProductPage{}, err
	}
	if err := checkRange("minReferenceCost", in.MinReferenceCost, in.MaxReferenceCost); err != nil {
		return ProductPage{}, err
	}

	var afterCode, afterText *string
	var afterNumber *decimal.Decimal
	if in.Cursor != "" {
		key, err := decodeProductCursor(in.Cursor, sort, in.Descending)
		if err != nil {
			return ProductPage{}, err
		}
		afterCode, afterText, afterNumber = &key.Code, &key.Text, &key.Number
	}
	var search *string
	if strings.TrimSpace(in.Search) != "" {
		value := strings.TrimSpace(in.Search)
		search = &value
	}

	queries := store.New(s.pool)
	rows, err := queries.ListProducts(ctx, gen.ListProductsParams{
		Search:           search,
		ProductType:      productTypeText(in.ProductType),
		DrugClass:        drugClassText(in.DrugClass),
		IsSold:           in.IsSold,
		CategoryID:       in.CategoryID,
		RackID:           in.RackID,
		MinSellingPrice:  moneyDecimal(in.MinSellingPrice),
		MaxSellingPrice:  moneyDecimal(in.MaxSellingPrice),
		MinReferenceCost: moneyDecimal(in.MinReferenceCost),
		MaxReferenceCost: moneyDecimal(in.MaxReferenceCost),
		Sort:             string(sort),
		Descending:       in.Descending,
		AfterText:        afterText,
		AfterNumber:      afterNumber,
		AfterCode:        afterCode,
		PageSize:         int32(in.Limit + 1),
	})
	if err != nil {
		return ProductPage{}, asDomainError(err)
	}

	page := ProductPage{}
	if len(rows) > in.Limit {
		rows = rows[:in.Limit]
		last := rows[len(rows)-1]
		cursor, err := encodeProductCursor(productKeyset{
			Sort: sort, Descending: in.Descending,
			Text: last.SortText, Number: last.SortNumber, Code: last.Code,
		})
		if err != nil {
			return ProductPage{}, err
		}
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
		product := row.Product
		product.Units = unitsByProduct[row.ID]
		product.Categories = categoriesByProduct[row.ID]
		page.Items = append(page.Items, product)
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
