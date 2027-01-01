// Package httpapi holds the purchase HTTP handlers. They are thin: read the
// request, call the service, map the result.
package httpapi

import (
	"context"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/platform/http/gen"
	"github.com/erwana32/apotekerza/internal/platform/pagination"
	"github.com/erwana32/apotekerza/internal/purchase/app"
	"github.com/erwana32/apotekerza/internal/purchase/domain"
)

// ActorFunc reads the signed-in user of a request, or fails. The composition
// root supplies it from identity, which purchase does not import.
type ActorFunc func(context.Context) (app.Actor, error)

// Handler implements the purchase operations of the generated strict server.
type Handler struct {
	service   *app.Service
	actorFrom ActorFunc
}

// NewHandler builds the purchase HTTP handler.
func NewHandler(service *app.Service, actorFrom ActorFunc) *Handler {
	return &Handler{service: service, actorFrom: actorFrom}
}

// ReceiveGoods posts a goods receipt: 201 for a new one, 200 for a repeated
// clientRequestId.
func (h *Handler) ReceiveGoods(ctx context.Context, request gen.ReceiveGoodsRequestObject) (gen.ReceiveGoodsResponseObject, error) {
	if request.Body == nil {
		return nil, domain.ErrValidation("body", "is required")
	}
	actor, err := h.actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	input, err := toGoodsReceipt(request.Body)
	if err != nil {
		return nil, err
	}
	received, err := h.service.ReceiveGoods(ctx, actor, input)
	if err != nil {
		return nil, err
	}
	record, err := h.service.GetGoodsReceipt(ctx, actor.CompanyID, received.ID)
	if err != nil {
		return nil, err
	}
	if received.Replayed {
		return gen.ReceiveGoods200JSONResponse(toAPIGoodsReceipt(record)), nil
	}
	return gen.ReceiveGoods201JSONResponse(toAPIGoodsReceipt(record)), nil
}

// PreviewGoodsReceipt computes the amounts of a receipt without saving it.
func (h *Handler) PreviewGoodsReceipt(ctx context.Context, request gen.PreviewGoodsReceiptRequestObject) (gen.PreviewGoodsReceiptResponseObject, error) {
	if request.Body == nil {
		return nil, domain.ErrValidation("body", "is required")
	}
	input, err := toPricingInput(request.Body)
	if err != nil {
		return nil, err
	}
	pricing, err := h.service.PreviewGoodsReceipt(ctx, input)
	if err != nil {
		return nil, err
	}
	return gen.PreviewGoodsReceipt200JSONResponse(toAPIPreview(pricing)), nil
}

// GetGoodsReceipt returns one receipt with its lines.
func (h *Handler) GetGoodsReceipt(ctx context.Context, request gen.GetGoodsReceiptRequestObject) (gen.GetGoodsReceiptResponseObject, error) {
	actor, err := h.actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	record, err := h.service.GetGoodsReceipt(ctx, actor.CompanyID, uuid.UUID(request.GoodsReceiptId))
	if err != nil {
		return nil, err
	}
	return gen.GetGoodsReceipt200JSONResponse(toAPIGoodsReceipt(record)), nil
}

// CancelGoodsReceipt cancels a posted receipt and returns it.
func (h *Handler) CancelGoodsReceipt(ctx context.Context, request gen.CancelGoodsReceiptRequestObject) (gen.CancelGoodsReceiptResponseObject, error) {
	if request.Body == nil {
		return nil, domain.ErrValidation("body", "is required")
	}
	actor, err := h.actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	receiptID := uuid.UUID(request.GoodsReceiptId)
	if err := h.service.CancelGoodsReceipt(ctx, actor, receiptID, request.Body.Reason); err != nil {
		return nil, err
	}
	record, err := h.service.GetGoodsReceipt(ctx, actor.CompanyID, receiptID)
	if err != nil {
		return nil, err
	}
	return gen.CancelGoodsReceipt200JSONResponse(toAPIGoodsReceipt(record)), nil
}

// ListGoodsReceipts returns one page, newest first.
func (h *Handler) ListGoodsReceipts(ctx context.Context, request gen.ListGoodsReceiptsRequestObject) (gen.ListGoodsReceiptsResponseObject, error) {
	actor, err := h.actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	params := request.Params
	input := app.ListGoodsReceiptsInput{CompanyID: actor.CompanyID, Limit: pagination.DefaultLimit}
	if params.Limit != nil && *params.Limit >= 1 && *params.Limit <= pagination.MaxLimit {
		input.Limit = *params.Limit
	}
	if params.Cursor != nil {
		input.Cursor = *params.Cursor
	}
	if params.Search != nil {
		input.Search = *params.Search
	}
	if params.SupplierId != nil {
		supplierID := uuid.UUID(*params.SupplierId)
		input.SupplierID = &supplierID
	}
	page, err := h.service.ListGoodsReceipts(ctx, input)
	if err != nil {
		return nil, err
	}
	items := make([]gen.GoodsReceiptSummary, len(page.Items))
	for i, record := range page.Items {
		items[i] = toAPIGoodsReceiptSummary(record)
	}
	return gen.ListGoodsReceipts200JSONResponse{Items: items, NextCursor: page.NextCursor}, nil
}
