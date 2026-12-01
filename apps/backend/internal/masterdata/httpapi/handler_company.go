package httpapi

import (
	"context"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/platform/http/gen"
)

// GetCompany returns the pharmacy. The path id is checked against the service;
// parentId is never editable here because branch management is deferred.
func (h *Handler) GetCompany(ctx context.Context, request gen.GetCompanyRequestObject) (gen.GetCompanyResponseObject, error) {
	company, err := h.module.Service().GetCompany(ctx, uuidValue(request.CompanyId))
	if err != nil {
		return nil, err
	}
	return gen.GetCompany200JSONResponse(toAPICompany(company)), nil
}

// UpdateCompany replaces the editable company fields. The APJ details are
// snapshotted onto documents when they are confirmed, never rewritten here.
func (h *Handler) UpdateCompany(ctx context.Context, request gen.UpdateCompanyRequestObject) (gen.UpdateCompanyResponseObject, error) {
	if request.Body == nil {
		return nil, domain.ErrValidation("body", "is required")
	}
	actor, err := actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	updated, err := h.module.Service().UpdateCompany(ctx, actor, uuidValue(request.CompanyId), companyInput(request.Body))
	if err != nil {
		return nil, err
	}
	return gen.UpdateCompany200JSONResponse(toAPICompany(updated)), nil
}
