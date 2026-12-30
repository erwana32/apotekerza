package httpapi

import (
	"context"

	"github.com/google/uuid"
	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/erwana32/apotekerza/internal/masterdata/app"
	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/platform/http/gen"
	"github.com/erwana32/apotekerza/internal/platform/money"
)

// ListProducts returns one page ordered by SKU.
func (h *Handler) ListProducts(ctx context.Context, request gen.ListProductsRequestObject) (gen.ListProductsResponseObject, error) {
	var productType *domain.ProductType
	if request.Params.ProductType != nil {
		value := domain.ProductType(*request.Params.ProductType)
		productType = &value
	}
	var drugClass *domain.DrugClass
	if request.Params.DrugClass != nil {
		value := domain.DrugClass(*request.Params.DrugClass)
		drugClass = &value
	}
	in := app.ListProductsInput{
		Limit:       limitOrDefault(request.Params.Limit),
		Cursor:      cursorOrEmpty(request.Params.Cursor),
		Search:      stringOrEmpty(request.Params.Search),
		ProductType: productType,
		DrugClass:   drugClass,
		IsSold:      request.Params.IsSold,
		CategoryID:  categoryFilter(request.Params.CategoryId),
		RackID:      rackFilter(request.Params.RackId),
	}
	if request.Params.Sort != nil {
		in.Sort = app.ProductSort(*request.Params.Sort)
	}
	if order := request.Params.Order; order != nil {
		if *order != gen.Asc && *order != gen.Desc {
			return nil, domain.ErrValidation("order", "must be asc or desc")
		}
		in.Descending = *order == gen.Desc
	}
	for _, filter := range []struct {
		field  string
		value  *gen.Money
		target **money.Money
	}{
		{"minSellingPrice", request.Params.MinSellingPrice, &in.MinSellingPrice},
		{"maxSellingPrice", request.Params.MaxSellingPrice, &in.MaxSellingPrice},
		{"minReferenceCost", request.Params.MinReferenceCost, &in.MinReferenceCost},
		{"maxReferenceCost", request.Params.MaxReferenceCost, &in.MaxReferenceCost},
	} {
		if filter.value == nil {
			continue
		}
		amount, err := money.NewMoney(string(*filter.value))
		if err != nil {
			return nil, domain.ErrValidation(filter.field, "is not a money amount")
		}
		*filter.target = &amount
	}
	page, err := h.module.Service().ListProducts(ctx, in)
	if err != nil {
		return nil, err
	}
	items := make([]gen.Product, 0, len(page.Items))
	for _, product := range page.Items {
		items = append(items, toAPIProduct(product))
	}
	return gen.ListProducts200JSONResponse(gen.ProductList{Items: items, NextCursor: page.NextCursor}), nil
}

// categoryFilter converts the optional categoryId query parameter.
func categoryFilter(value *openapi_types.UUID) *uuid.UUID {
	if value == nil {
		return nil
	}
	id := uuid.UUID(*value)
	return &id
}

// rackFilter converts the optional rackId query parameter.
func rackFilter(value *openapi_types.UUID) *uuid.UUID {
	if value == nil {
		return nil
	}
	id := uuid.UUID(*value)
	return &id
}

// CreateProduct creates a product and its unit set in one transaction.
func (h *Handler) CreateProduct(ctx context.Context, request gen.CreateProductRequestObject) (gen.CreateProductResponseObject, error) {
	if request.Body == nil {
		return nil, domain.ErrValidation("body", "is required")
	}
	in, err := productInput(createProductBody(request.Body))
	if err != nil {
		return nil, err
	}
	actor, err := actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	created, err := h.module.Service().CreateProduct(ctx, actor, in)
	if err != nil {
		return nil, err
	}
	return gen.CreateProduct201JSONResponse(toAPIProduct(created)), nil
}

// GetProduct returns one product with its units.
func (h *Handler) GetProduct(ctx context.Context, request gen.GetProductRequestObject) (gen.GetProductResponseObject, error) {
	product, err := h.module.Service().GetProduct(ctx, uuidValue(request.ProductId))
	if err != nil {
		return nil, err
	}
	return gen.GetProduct200JSONResponse(toAPIProduct(product)), nil
}

// UpdateProduct replaces the editable fields and the unit set. Deactivation is
// isSold false; a product is never deleted.
func (h *Handler) UpdateProduct(ctx context.Context, request gen.UpdateProductRequestObject) (gen.UpdateProductResponseObject, error) {
	if request.Body == nil {
		return nil, domain.ErrValidation("body", "is required")
	}
	in, err := productInput(*request.Body)
	if err != nil {
		return nil, err
	}
	actor, err := actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	updated, err := h.module.Service().UpdateProduct(ctx, actor, uuidValue(request.ProductId), in)
	if err != nil {
		return nil, err
	}
	return gen.UpdateProduct200JSONResponse(toAPIProduct(updated)), nil
}
