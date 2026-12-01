package httpapi

import (
	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/platform/http/gen"
	openapi_types "github.com/oapi-codegen/runtime/types"
)

func toAPICompany(c domain.Company) gen.Company {
	result := gen.Company{
		Id:                   openapi_types.UUID(c.ID),
		Name:                 c.Name,
		LicenceNumber:        c.LicenceNumber,
		PharmacistInCharge:   c.PharmacistInCharge,
		PharmacistSipaNumber: c.PharmacistSIPANumber,
		PharmacistStraNumber: c.PharmacistSTRANumber,
		Address:              c.Address,
		Phone:                c.Phone,
		Email:                c.Email,
		IsActive:             c.IsActive,
		CreatedAt:            c.CreatedAt,
		CreatedBy:            toAPIUserRef(c.CreatedBy),
		UpdatedAt:            c.UpdatedAt,
		UpdatedBy:            toAPIUserRef(c.UpdatedBy),
	}
	if c.ParentID != nil {
		id := openapi_types.UUID(*c.ParentID)
		result.ParentId = &id
	}
	return result
}
