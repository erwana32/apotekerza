package httpapi

import (
	"context"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/platform/http/gen"
)

// ListRacks returns one page of the company's racks ordered by name.
func (h *Handler) ListRacks(ctx context.Context, request gen.ListRacksRequestObject) (gen.ListRacksResponseObject, error) {
	actor, err := actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	page, err := h.module.Service().ListRacks(ctx, actor.CompanyID, masterListInput(
		request.Params.Limit, request.Params.Cursor, request.Params.Search, request.Params.IsActive))
	if err != nil {
		return nil, err
	}
	items := make([]gen.Rack, 0, len(page.Items))
	for _, item := range page.Items {
		items = append(items, toAPIRack(item))
	}
	return gen.ListRacks200JSONResponse(gen.RackList{Items: items, NextCursor: page.NextCursor}), nil
}

// CreateRack adds a rack to the company's master.
func (h *Handler) CreateRack(ctx context.Context, request gen.CreateRackRequestObject) (gen.CreateRackResponseObject, error) {
	if request.Body == nil {
		return nil, domain.ErrValidation("body", "is required")
	}
	actor, err := actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	created, err := h.module.Service().CreateRack(ctx, actor, masterCreateInput(request.Body.Name))
	if err != nil {
		return nil, err
	}
	return gen.CreateRack201JSONResponse(toAPIRack(created)), nil
}

// GetRack returns one rack of the company.
func (h *Handler) GetRack(ctx context.Context, request gen.GetRackRequestObject) (gen.GetRackResponseObject, error) {
	actor, err := actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	rack, err := h.module.Service().GetRack(ctx, actor.CompanyID, uuidValue(request.RackId))
	if err != nil {
		return nil, err
	}
	return gen.GetRack200JSONResponse(toAPIRack(rack)), nil
}

// UpdateRack renames the rack and sets its active flag. A rack is never deleted.
func (h *Handler) UpdateRack(ctx context.Context, request gen.UpdateRackRequestObject) (gen.UpdateRackResponseObject, error) {
	if request.Body == nil {
		return nil, domain.ErrValidation("body", "is required")
	}
	actor, err := actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	updated, err := h.module.Service().UpdateRack(ctx, actor, uuidValue(request.RackId),
		masterUpdateInput(request.Body.Name, request.Body.IsActive))
	if err != nil {
		return nil, err
	}
	return gen.UpdateRack200JSONResponse(toAPIRack(updated)), nil
}
