package store

import (
	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
)

// userRefFromRow builds the "who touched the row" reference of a read row. The
// id is stored on the row; the display name comes from the LEFT JOIN against
// identity_users, so a missing user (or none at all) leaves the name empty and
// the reference nil rather than inventing a value.
func userRefFromRow(id *uuid.UUID, displayName *string) *domain.UserRef {
	if id == nil {
		return nil
	}
	ref := domain.UserRef{ID: *id}
	if displayName != nil {
		ref.DisplayName = *displayName
	}
	return &ref
}
