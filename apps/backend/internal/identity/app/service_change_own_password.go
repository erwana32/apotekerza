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

// ChangeOwnPassword replaces the signed-in user's password. It verifies the
// current password with the same argon2id work and the same
// ErrInvalidCredentials answer as login, then hashes the new one and revokes
// every other session, so a stolen cookie stops working while the browser that
// made the change stays signed in.
//
// The plain password never leaves this function: only its hash reaches the
// store, and the audit row names the field without any value.
func (s *Service) ChangeOwnPassword(ctx context.Context, actor *SessionContext, currentPassword, newPassword string) error {
	if actor == nil || actor.UserID == uuid.Nil {
		return domain.ErrSessionExpired
	}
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

		row, err := queries.GetUserByID(ctx, actor.UserID)
		if errors.Is(err, store.ErrUserNotFound) {
			// The session outlived its account; no password can be changed.
			return domain.ErrSessionExpired
		}
		if err != nil {
			return err
		}
		user := row.IdentityUser

		if err := domain.VerifyPassword(user.PasswordHash, currentPassword); err != nil {
			if errors.Is(err, domain.ErrPasswordMismatch) {
				return domain.ErrInvalidCredentials
			}
			return err
		}

		if _, err := queries.UpdateUserPasswordHash(ctx, gen.UpdateUserPasswordHashParams{
			ID:           user.ID,
			PasswordHash: passwordHash,
			UpdatedBy:    toPgUUID(actor.UserID),
		}); err != nil {
			return err
		}

		if err := queries.RevokeOtherSessionsForUser(ctx, gen.RevokeOtherSessionsForUserParams{
			UserID: user.ID,
			ID:     actor.SessionID,
		}); err != nil {
			return err
		}

		return recordAudit(ctx, queries, auditInput{
			companyID: user.CompanyID,
			actorID:   &user.ID,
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
