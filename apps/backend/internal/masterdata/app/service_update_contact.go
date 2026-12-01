package app

import (
	"context"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/masterdata/store"
	"github.com/erwana32/apotekerza/internal/masterdata/store/gen"
	"github.com/erwana32/apotekerza/internal/platform/db"
)

// UpdateContact replaces the editable fields and audits what moved.
// Deactivating means IsActive false; a contact is never deleted.
func (s *Service) UpdateContact(ctx context.Context, actor Actor, contactID uuid.UUID, in ContactInput) (domain.Contact, error) {
	proposed := in.normalized().toDomain(contactID)
	if err := domain.ValidateContact(proposed); err != nil {
		return domain.Contact{}, err
	}

	var updated domain.Contact
	err := db.WithTx(ctx, s.pool, func(ctx context.Context, tx pgx.Tx) error {
		queries := store.New(tx)
		before, err := queries.GetContactByID(ctx, contactID)
		if err != nil {
			return contactStoreError(err)
		}

		stored, err := queries.UpdateContact(ctx, gen.UpdateContactParams{
			ID:         proposed.ID,
			IsSupplier: proposed.IsSupplier,
			IsCustomer: proposed.IsCustomer,
			IsPbf:      proposed.IsPBF,
			Name:       proposed.Name,
			Address:    proposed.Address,
			Phone:      proposed.Phone,
			Email:      proposed.Email,
			Notes:      proposed.Notes,
			IsActive:   proposed.IsActive,
			UpdatedBy:  actor.userID(),
		})
		if err != nil {
			return contactStoreError(err)
		}

		updated = stored
		updated.CreatedBy = before.CreatedBy
		updated.UpdatedBy = actor.ref()
		action := domain.ActionUpdate
		if before.IsActive && !updated.IsActive {
			action = domain.ActionDeactivate
		}
		return s.recordAudit(ctx, tx, AuditEvent{
			CompanyID:   actor.CompanyID,
			ActorUserID: actor.userID(),
			Action:      action,
			Entity:      domain.EntityContact,
			EntityID:    &updated.ID,
			Changes:     contactAuditChanges(before, updated),
		})
	})
	if err != nil {
		return domain.Contact{}, asDomainError(err)
	}
	return updated, nil
}
