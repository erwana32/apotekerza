package httpapi

import (
	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/platform/http/gen"
	openapi_types "github.com/oapi-codegen/runtime/types"
)

// toAPIRack maps a rack to the API shape.
func toAPIRack(rack domain.Rack) gen.Rack {
	return gen.Rack{
		Id:        openapi_types.UUID(rack.ID),
		Name:      rack.Name,
		IsActive:  rack.IsActive,
		CreatedAt: rack.CreatedAt,
		CreatedBy: toAPIUserRef(rack.CreatedBy),
		UpdatedAt: rack.UpdatedAt,
		UpdatedBy: toAPIUserRef(rack.UpdatedBy),
	}
}
