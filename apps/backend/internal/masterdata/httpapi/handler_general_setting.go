package httpapi

import (
	"context"

	"github.com/erwana32/apotekerza/internal/masterdata/app"
	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/platform/http/gen"
)

// GetGeneralSettings returns the settings of the signed-in user's company.
func (h *Handler) GetGeneralSettings(ctx context.Context, _ gen.GetGeneralSettingsRequestObject) (gen.GetGeneralSettingsResponseObject, error) {
	actor, err := actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	settings, err := h.module.Service().GetGeneralSettings(ctx, actor.CompanyID)
	if err != nil {
		return nil, err
	}
	return gen.GetGeneralSettings200JSONResponse(toAPIGeneralSettings(settings)), nil
}

// UpdateGeneralSettings saves all of them.
func (h *Handler) UpdateGeneralSettings(ctx context.Context, request gen.UpdateGeneralSettingsRequestObject) (gen.UpdateGeneralSettingsResponseObject, error) {
	if request.Body == nil {
		return nil, domain.ErrValidation("body", "is required")
	}
	actor, err := actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	settings, err := h.module.Service().UpdateGeneralSettings(ctx, actor, app.GeneralSettings{
		BlockReceiptNearExpiry: request.Body.BlockReceiptNearExpiry,
		ReceiptMinExpiryMonths: request.Body.ReceiptMinExpiryMonths,
		BlockSaleNearExpiry:    request.Body.BlockSaleNearExpiry,
		SaleMinExpiryMonths:    request.Body.SaleMinExpiryMonths,
		DefaultTaxRuleID:       request.Body.DefaultTaxRuleId,
	})
	if err != nil {
		return nil, err
	}
	return gen.UpdateGeneralSettings200JSONResponse(toAPIGeneralSettings(settings)), nil
}
