package httpapi

import (
	"context"

	"github.com/erwana32/apotekerza/internal/masterdata/app"
	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/platform/http/gen"
)

// ListWarehouses returns one page of the company's warehouses ordered by name.
func (h *Handler) ListWarehouses(ctx context.Context, request gen.ListWarehousesRequestObject) (gen.ListWarehousesResponseObject, error) {
	actor, err := actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	page, err := h.module.Service().ListWarehouses(ctx, actor.CompanyID, masterListInput(
		request.Params.Limit, request.Params.Cursor, request.Params.Search, request.Params.IsActive))
	if err != nil {
		return nil, err
	}
	items := make([]gen.Warehouse, 0, len(page.Items))
	for _, item := range page.Items {
		items = append(items, toAPIWarehouse(item))
	}
	return gen.ListWarehouses200JSONResponse(gen.WarehouseList{Items: items, NextCursor: page.NextCursor}), nil
}

// CreateWarehouse adds a warehouse to the company's master. isDefault is not
// accepted: the API cannot set or change the default.
func (h *Handler) CreateWarehouse(ctx context.Context, request gen.CreateWarehouseRequestObject) (gen.CreateWarehouseResponseObject, error) {
	if request.Body == nil {
		return nil, domain.ErrValidation("body", "is required")
	}
	actor, err := actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	created, err := h.module.Service().CreateWarehouse(ctx, actor, app.WarehouseInput{
		Name:     request.Body.Name,
		HeadName: request.Body.HeadName,
		IsActive: true,
	})
	if err != nil {
		return nil, err
	}
	return gen.CreateWarehouse201JSONResponse(toAPIWarehouse(created)), nil
}

// GetWarehouse returns one warehouse of the company.
func (h *Handler) GetWarehouse(ctx context.Context, request gen.GetWarehouseRequestObject) (gen.GetWarehouseResponseObject, error) {
	actor, err := actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	warehouse, err := h.module.Service().GetWarehouse(ctx, actor.CompanyID, uuidValue(request.WarehouseId))
	if err != nil {
		return nil, err
	}
	return gen.GetWarehouse200JSONResponse(toAPIWarehouse(warehouse)), nil
}

// UpdateWarehouse replaces the name, head, and active flag. isDefault is not
// accepted; deactivating the default returns DEFAULT_WAREHOUSE_REQUIRED.
func (h *Handler) UpdateWarehouse(ctx context.Context, request gen.UpdateWarehouseRequestObject) (gen.UpdateWarehouseResponseObject, error) {
	if request.Body == nil {
		return nil, domain.ErrValidation("body", "is required")
	}
	actor, err := actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	updated, err := h.module.Service().UpdateWarehouse(ctx, actor, uuidValue(request.WarehouseId), app.WarehouseInput{
		Name:     request.Body.Name,
		HeadName: request.Body.HeadName,
		IsActive: request.Body.IsActive,
	})
	if err != nil {
		return nil, err
	}
	return gen.UpdateWarehouse200JSONResponse(toAPIWarehouse(updated)), nil
}
