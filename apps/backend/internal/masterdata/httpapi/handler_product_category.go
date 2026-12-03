package httpapi

import (
	"context"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/platform/http/gen"
)

// ListProductCategories returns one page of the company's product categorys ordered by name.
func (h *Handler) ListProductCategories(ctx context.Context, request gen.ListProductCategoriesRequestObject) (gen.ListProductCategoriesResponseObject, error) {
	actor, err := actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	page, err := h.module.Service().ListProductCategories(ctx, actor.CompanyID, masterListInput(
		request.Params.Limit, request.Params.Cursor, request.Params.Search, request.Params.IsActive))
	if err != nil {
		return nil, err
	}
	items := make([]gen.ProductCategory, 0, len(page.Items))
	for _, item := range page.Items {
		items = append(items, toAPIProductCategory(item))
	}
	return gen.ListProductCategories200JSONResponse(gen.ProductCategoryList{Items: items, NextCursor: page.NextCursor}), nil
}

// CreateProductCategory adds a product category to the company's master.
func (h *Handler) CreateProductCategory(ctx context.Context, request gen.CreateProductCategoryRequestObject) (gen.CreateProductCategoryResponseObject, error) {
	if request.Body == nil {
		return nil, domain.ErrValidation("body", "is required")
	}
	actor, err := actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	created, err := h.module.Service().CreateProductCategory(ctx, actor, masterCreateInput(request.Body.Name))
	if err != nil {
		return nil, err
	}
	return gen.CreateProductCategory201JSONResponse(toAPIProductCategory(created)), nil
}

// GetProductCategory returns one product category of the company.
func (h *Handler) GetProductCategory(ctx context.Context, request gen.GetProductCategoryRequestObject) (gen.GetProductCategoryResponseObject, error) {
	actor, err := actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	entry, err := h.module.Service().GetProductCategory(ctx, actor.CompanyID, uuidValue(request.ProductCategoryId))
	if err != nil {
		return nil, err
	}
	return gen.GetProductCategory200JSONResponse(toAPIProductCategory(entry)), nil
}

// UpdateProductCategory renames the product category and sets its active flag. Deactivation is
// isActive false; a product category is never deleted.
func (h *Handler) UpdateProductCategory(ctx context.Context, request gen.UpdateProductCategoryRequestObject) (gen.UpdateProductCategoryResponseObject, error) {
	if request.Body == nil {
		return nil, domain.ErrValidation("body", "is required")
	}
	actor, err := actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	updated, err := h.module.Service().UpdateProductCategory(ctx, actor, uuidValue(request.ProductCategoryId), masterUpdateInput(request.Body.Name, request.Body.IsActive))
	if err != nil {
		return nil, err
	}
	return gen.UpdateProductCategory200JSONResponse(toAPIProductCategory(updated)), nil
}
