package app

import (
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/erwana32/apotekerza/internal/identity/domain"
)

// toPgUUID converts a non-null uuid to the pgtype form sqlc uses for nullable
// uuid columns.
func toPgUUID(id uuid.UUID) pgtype.UUID {
	return pgtype.UUID{Bytes: id, Valid: true}
}

// fromPgUUID converts a nullable pgtype.UUID to a *uuid.UUID.
func fromPgUUID(value pgtype.UUID) *uuid.UUID {
	if !value.Valid {
		return nil
	}
	id := uuid.UUID(value.Bytes)
	return &id
}

// actorPgUUID writes the actor into a created_by/updated_by column, or NULL for
// a system action (a command run without a session).
func actorPgUUID(actor *SessionContext) pgtype.UUID {
	if actor == nil {
		return pgtype.UUID{}
	}
	return toPgUUID(actor.UserID)
}

// actorRef is the same actor as the domain reference a response shows. A system
// action leaves the columns NULL, so the response has no "Diubah oleh".
func actorRef(actor *SessionContext) *domain.UserRef {
	if actor == nil {
		return nil
	}
	return &domain.UserRef{ID: actor.UserID, DisplayName: actor.DisplayName}
}

// userRefFromRow builds the "who touched the row" reference of a read row. The
// id is stored on the row; the display name comes from the LEFT JOIN against
// identity_users, so a missing user leaves the reference nil rather than
// inventing a name.
func userRefFromRow(id pgtype.UUID, displayName *string) *domain.UserRef {
	if !id.Valid {
		return nil
	}
	ref := domain.UserRef{ID: uuid.UUID(id.Bytes)}
	if displayName != nil {
		ref.DisplayName = *displayName
	}
	return &ref
}
