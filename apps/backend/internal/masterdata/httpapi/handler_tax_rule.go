package httpapi

import (
	"context"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/platform/http/gen"
)

// ListTaxRules returns every VAT rule; this set is small configuration data.
func (h *Handler) ListTaxRules(ctx context.Context, _ gen.ListTaxRulesRequestObject) (gen.ListTaxRulesResponseObject, error) {
	rules, err := h.module.Service().ListTaxRules(ctx)
	if err != nil {
		return nil, err
	}
	// Sent with the list so the product form needs no right to read settings.
	actor, err := actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	settings, err := h.module.Service().GetGeneralSettings(ctx, actor.CompanyID)
	if err != nil {
		return nil, err
	}
	list := gen.TaxRuleList{Items: make([]gen.TaxRule, 0, len(rules))}
	for _, rule := range rules {
		list.Items = append(list.Items, toAPITaxRule(rule))
		// A deactivated rule is no longer a default.
		if settings.DefaultTaxRuleID != nil && rule.ID == *settings.DefaultTaxRuleID && rule.IsActive {
			list.DefaultTaxRuleId = settings.DefaultTaxRuleID
		}
	}
	return gen.ListTaxRules200JSONResponse(list), nil
}

// CreateTaxRule creates a VAT rule.
func (h *Handler) CreateTaxRule(ctx context.Context, request gen.CreateTaxRuleRequestObject) (gen.CreateTaxRuleResponseObject, error) {
	if request.Body == nil {
		return nil, domain.ErrValidation("body", "is required")
	}
	in, err := taxRuleInput(request.Body)
	if err != nil {
		return nil, err
	}
	actor, err := actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	created, err := h.module.Service().CreateTaxRule(ctx, actor, in)
	if err != nil {
		return nil, err
	}
	return gen.CreateTaxRule201JSONResponse(toAPITaxRule(created)), nil
}

// GetTaxRule returns one VAT rule.
func (h *Handler) GetTaxRule(ctx context.Context, request gen.GetTaxRuleRequestObject) (gen.GetTaxRuleResponseObject, error) {
	rule, err := h.module.Service().GetTaxRule(ctx, uuidValue(request.TaxRuleId))
	if err != nil {
		return nil, err
	}
	return gen.GetTaxRule200JSONResponse(toAPITaxRule(rule)), nil
}

// UpdateTaxRule replaces the editable fields. Deactivation is isActive false.
func (h *Handler) UpdateTaxRule(ctx context.Context, request gen.UpdateTaxRuleRequestObject) (gen.UpdateTaxRuleResponseObject, error) {
	if request.Body == nil {
		return nil, domain.ErrValidation("body", "is required")
	}
	in, err := updateTaxRuleInput(request.Body)
	if err != nil {
		return nil, err
	}
	actor, err := actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	updated, err := h.module.Service().UpdateTaxRule(ctx, actor, uuidValue(request.TaxRuleId), in)
	if err != nil {
		return nil, err
	}
	return gen.UpdateTaxRule200JSONResponse(toAPITaxRule(updated)), nil
}
