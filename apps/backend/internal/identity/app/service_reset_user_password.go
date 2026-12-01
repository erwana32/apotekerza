package app

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/erwana32/apotekerza/internal/identity/domain"
	"github.com/erwana32/apotekerza/internal/identity/store"
	"github.com/erwana32/apotekerza/internal/identity/store/gen"
	"github.com/erwana32/apotekerza/internal/platform/db"
)

// ResetUserPassword lets an Administrator set a new password for another user.
// Every session of that user is revoked, because the reason for a reset is
// often a forgotten or compromised credential: an old cookie must stop working.
//
// Permission (identity.user.write) is checked by the guard, not here. The plain
// password never leaves this function, and the audit row names the field only.
func (s *Service) ResetUserPassword(ctx context.Context, actor *SessionContext, userID uuid.UUID, newPassword string) error {
	if len(newPassword) < MinPasswordLength {
		return domain.ErrValidation("newPassword", "must be at least 8 characters")
	}

	// Hash before opening the transaction: argon2id is deliberately slow and
	// must not hold a database transaction open.
	passwordHash, err := domain.HashPassword(newPassword)
	if err != nil {
		return asDomainError(err)
	}

	err = db.WithTx(ctx, s.pool, func(ctx context.Context, tx pgx.Tx) error {
		queries := store.New(tx)

		row, err := queries.GetUserByID(ctx, userID)
		if errors.Is(err, store.ErrUserNotFound) {
			return domain.ErrUserNotFound
		}
		if err != nil {
			return err
		}
		user := row.IdentityUser

		if _, err := queries.UpdateUserPasswordHash(ctx, gen.UpdateUserPasswordHashParams{
			ID:           user.ID,
			PasswordHash: passwordHash,
			UpdatedBy:    actorPgUUID(actor),
		}); err != nil {
			return err
		}

		if err := queries.RevokeSessionsForUser(ctx, user.ID); err != nil {
			return err
		}

		return recordAudit(ctx, queries, auditInput{
			companyID: user.CompanyID,
			actorID:   actorUserID(actor),
			action:    domain.ActionUpdate,
			entity:    domain.EntityUser,
			entityID:  &user.ID,
			// Field name only: a password is never written to history.
			changes: map[string]any{"password": map[string]any{"changed": true}},
		})
	})
	if err != nil {
		return asDomainError(err)
	}
	return nil
}
