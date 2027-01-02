// Package httpapi holds the pos HTTP handlers. They are thin: read the request,
// call the service, map the result.
package httpapi

import (
	"context"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/platform/http/gen"
	"github.com/erwana32/apotekerza/internal/platform/pagination"
	"github.com/erwana32/apotekerza/internal/pos/app"
	"github.com/erwana32/apotekerza/internal/pos/domain"
)

// ActorFunc reads the signed-in user of a request, or fails. The composition
// root supplies it from identity, which pos does not import.
type ActorFunc func(context.Context) (app.Actor, error)

// Handler implements the pos operations of the generated strict server.
type Handler struct {
	service   *app.Service
	actorFrom ActorFunc
}

// NewHandler builds the pos HTTP handler.
func NewHandler(service *app.Service, actorFrom ActorFunc) *Handler {
	return &Handler{service: service, actorFrom: actorFrom}
}

// PreviewSale prices a sale without saving it.
func (h *Handler) PreviewSale(ctx context.Context, request gen.PreviewSaleRequestObject) (gen.PreviewSaleResponseObject, error) {
	if request.Body == nil {
		return nil, domain.ErrValidation("body", "is required")
	}
	actor, err := h.actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	lines, err := toLineInputs(request.Body.Lines)
	if err != nil {
		return nil, err
	}
	preview, err := h.service.PreviewSale(ctx, actor.CompanyID, lines)
	if err != nil {
		return nil, err
	}
	return gen.PreviewSale200JSONResponse(toAPIPreview(preview)), nil
}

// CreateSale posts a sale: 201 for a new one, 200 for a repeated
// clientRequestId.
func (h *Handler) CreateSale(ctx context.Context, request gen.CreateSaleRequestObject) (gen.CreateSaleResponseObject, error) {
	if request.Body == nil {
		return nil, domain.ErrValidation("body", "is required")
	}
	actor, err := h.actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	input, err := toNewSale(request.Body)
	if err != nil {
		return nil, err
	}
	created, err := h.service.CreateSale(ctx, actor, input)
	if err != nil {
		return nil, err
	}
	record, err := h.service.GetSale(ctx, actor.CompanyID, created.ID)
	if err != nil {
		return nil, err
	}
	if created.Replayed {
		return gen.CreateSale200JSONResponse(toAPISale(record)), nil
	}
	return gen.CreateSale201JSONResponse(toAPISale(record)), nil
}

// GetSale returns one sale with its lines.
func (h *Handler) GetSale(ctx context.Context, request gen.GetSaleRequestObject) (gen.GetSaleResponseObject, error) {
	actor, err := h.actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	record, err := h.service.GetSale(ctx, actor.CompanyID, uuid.UUID(request.SaleId))
	if err != nil {
		return nil, err
	}
	return gen.GetSale200JSONResponse(toAPISale(record)), nil
}

// ListSales returns one page, newest first.
func (h *Handler) ListSales(ctx context.Context, request gen.ListSalesRequestObject) (gen.ListSalesResponseObject, error) {
	actor, err := h.actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	params := request.Params
	input := app.ListSalesInput{CompanyID: actor.CompanyID, Limit: pagination.DefaultLimit}
	if params.Limit != nil && *params.Limit >= 1 && *params.Limit <= pagination.MaxLimit {
		input.Limit = *params.Limit
	}
	if params.Cursor != nil {
		input.Cursor = *params.Cursor
	}
	if params.Search != nil {
		input.Search = *params.Search
	}
	page, err := h.service.ListSales(ctx, input)
	if err != nil {
		return nil, err
	}
	items := make([]gen.SaleSummary, len(page.Items))
	for i, record := range page.Items {
		items[i] = toAPISaleSummary(record)
	}
	return gen.ListSales200JSONResponse{Items: items, NextCursor: page.NextCursor}, nil
}
