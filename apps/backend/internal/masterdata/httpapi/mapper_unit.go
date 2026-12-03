package httpapi

import (
	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/platform/http/gen"
	openapi_types "github.com/oapi-codegen/runtime/types"
)

func toAPIUnit(entry domain.Unit) gen.Unit {
	return gen.Unit{
		Id:        openapi_types.UUID(entry.ID),
		Name:      entry.Name,
		IsActive:  entry.IsActive,
		CreatedAt: entry.CreatedAt,
		CreatedBy: toAPIUserRef(entry.CreatedBy),
		UpdatedAt: entry.UpdatedAt,
		UpdatedBy: toAPIUserRef(entry.UpdatedBy),
	}
}
