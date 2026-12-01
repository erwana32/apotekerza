package httpapi

import (
	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/platform/http/gen"
	openapi_types "github.com/oapi-codegen/runtime/types"
)

// toAPIUserRef maps "Dibuat oleh"/"Diubah oleh" to the API shape. nil means a
// system action or an older row, and the property is omitted.
func toAPIUserRef(ref *domain.UserRef) *gen.UserRef {
	if ref == nil {
		return nil
	}
	return &gen.UserRef{
		Id:          openapi_types.UUID(ref.ID),
		DisplayName: ref.DisplayName,
	}
}
