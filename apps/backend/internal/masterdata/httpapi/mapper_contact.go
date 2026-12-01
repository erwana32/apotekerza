package httpapi

import (
	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/platform/http/gen"
	openapi_types "github.com/oapi-codegen/runtime/types"
)

func toAPIContact(c domain.Contact) gen.Contact {
	return gen.Contact{
		Id:         openapi_types.UUID(c.ID),
		IsSupplier: c.IsSupplier,
		IsCustomer: c.IsCustomer,
		IsPbf:      c.IsPBF,
		Name:       c.Name,
		Address:    c.Address,
		Phone:      c.Phone,
		Email:      c.Email,
		Notes:      c.Notes,
		IsActive:   c.IsActive,
		CreatedAt:  c.CreatedAt,
		CreatedBy:  toAPIUserRef(c.CreatedBy),
		UpdatedAt:  c.UpdatedAt,
		UpdatedBy:  toAPIUserRef(c.UpdatedBy),
	}
}

func toAPITaxRule(rule domain.TaxRule) gen.TaxRule {
	return gen.TaxRule{
		Id:          openapi_types.UUID(rule.ID),
		Name:        rule.Name,
		RatePercent: rule.RatePercent.StringFixed(2),
		IsActive:    rule.IsActive,
		CreatedAt:   rule.CreatedAt,
		CreatedBy:   toAPIUserRef(rule.CreatedBy),
		UpdatedAt:   rule.UpdatedAt,
		UpdatedBy:   toAPIUserRef(rule.UpdatedBy),
	}
}
