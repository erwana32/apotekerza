package httpapi

import (
	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/platform/http/gen"
	openapi_types "github.com/oapi-codegen/runtime/types"
)

// toAPIWarehouse maps a warehouse to the API shape. isDefault is response-only:
// the write requests do not accept it.
func toAPIWarehouse(warehouse domain.Warehouse) gen.Warehouse {
	return gen.Warehouse{
		Id:        openapi_types.UUID(warehouse.ID),
		Name:      warehouse.Name,
		HeadName:  warehouse.HeadName,
		IsActive:  warehouse.IsActive,
		IsDefault: warehouse.IsDefault,
		CreatedAt: warehouse.CreatedAt,
		CreatedBy: toAPIUserRef(warehouse.CreatedBy),
		UpdatedAt: warehouse.UpdatedAt,
		UpdatedBy: toAPIUserRef(warehouse.UpdatedBy),
	}
}
