package httpapi

import (
	"context"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/platform/http/gen"
)

// ListUnits returns one page of the company's units ordered by name.
func (h *Handler) ListUnits(ctx context.Context, request gen.ListUnitsRequestObject) (gen.ListUnitsResponseObject, error) {
	actor, err := actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	page, err := h.module.Service().ListUnits(ctx, actor.CompanyID, masterListInput(
		request.Params.Limit, request.Params.Cursor, request.Params.Search, request.Params.IsActive))
	if err != nil {
		return nil, err
	}
	items := make([]gen.Unit, 0, len(page.Items))
	for _, item := range page.Items {
		items = append(items, toAPIUnit(item))
	}
	return gen.ListUnits200JSONResponse(gen.UnitList{Items: items, NextCursor: page.NextCursor}), nil
}

// CreateUnit adds a unit to the company's master.
func (h *Handler) CreateUnit(ctx context.Context, request gen.CreateUnitRequestObject) (gen.CreateUnitResponseObject, error) {
	if request.Body == nil {
		return nil, domain.ErrValidation("body", "is required")
	}
	actor, err := actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	created, err := h.module.Service().CreateUnit(ctx, actor, masterCreateInput(request.Body.Name))
	if err != nil {
		return nil, err
	}
	return gen.CreateUnit201JSONResponse(toAPIUnit(created)), nil
}

// GetUnit returns one unit of the company.
func (h *Handler) GetUnit(ctx context.Context, request gen.GetUnitRequestObject) (gen.GetUnitResponseObject, error) {
	actor, err := actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	entry, err := h.module.Service().GetUnit(ctx, actor.CompanyID, uuidValue(request.UnitId))
	if err != nil {
		return nil, err
	}
	return gen.GetUnit200JSONResponse(toAPIUnit(entry)), nil
}

// UpdateUnit renames the unit and sets its active flag. Deactivation is
// isActive false; a unit is never deleted.
func (h *Handler) UpdateUnit(ctx context.Context, request gen.UpdateUnitRequestObject) (gen.UpdateUnitResponseObject, error) {
	if request.Body == nil {
		return nil, domain.ErrValidation("body", "is required")
	}
	actor, err := actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	updated, err := h.module.Service().UpdateUnit(ctx, actor, uuidValue(request.UnitId), masterUpdateInput(request.Body.Name, request.Body.IsActive))
	if err != nil {
		return nil, err
	}
	return gen.UpdateUnit200JSONResponse(toAPIUnit(updated)), nil
}
