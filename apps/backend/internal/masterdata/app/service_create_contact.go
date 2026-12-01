package app

import (
	"context"
	"errors"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/masterdata/store"
	"github.com/erwana32/apotekerza/internal/masterdata/store/gen"
	"github.com/erwana32/apotekerza/internal/platform/db"
	"github.com/erwana32/apotekerza/internal/platform/ids"
)

// ContactInput is the editable part of a contact. Create and update share it
// because both replace every editable field.
type ContactInput struct {
	IsSupplier bool
	IsCustomer bool
	IsPBF      bool
	Name       string
	Address    *string
	Phone      *string
	Email      *string
	Notes      *string
	IsActive   bool
}

// normalized trims the name and turns an empty optional value into NULL.
func (in ContactInput) normalized() ContactInput {
	in.Name = strings.TrimSpace(in.Name)
	in.Address = optionalText(in.Address)
	in.Phone = optionalText(in.Phone)
	in.Email = optionalText(in.Email)
	in.Notes = optionalText(in.Notes)
	return in
}

// toDomain converts the input to the domain type; the caller validates it.
func (in ContactInput) toDomain(contactID uuid.UUID) domain.Contact {
	return domain.Contact{
		ID:         contactID,
		IsSupplier: in.IsSupplier,
		IsCustomer: in.IsCustomer,
		IsPBF:      in.IsPBF,
		Name:       in.Name,
		Address:    in.Address,
		Phone:      in.Phone,
		Email:      in.Email,
		Notes:      in.Notes,
		IsActive:   in.IsActive,
	}
}

// contactStoreError maps a store sentinel to the module's domain error.
func contactStoreError(err error) error {
	if errors.Is(err, store.ErrContactNotFound) {
		return domain.ErrContactNotFound
	}
	return err
}

// CreateContact creates a supplier, a customer, or both, and audits it. Only a
// supplier can be a PBF; a contact is deactivated through IsActive false and is
// never deleted.
func (s *Service) CreateContact(ctx context.Context, actor Actor, in ContactInput) (domain.Contact, error) {
	contactID, err := ids.New()
	if err != nil {
		return domain.Contact{}, asDomainError(err)
	}
	contact := in.normalized().toDomain(contactID)
	if err := domain.ValidateContact(contact); err != nil {
		return domain.Contact{}, err
	}

	err = db.WithTx(ctx, s.pool, func(ctx context.Context, tx pgx.Tx) error {
		created, err := store.New(tx).InsertContact(ctx, gen.InsertContactParams{
			ID:         contact.ID,
			IsSupplier: contact.IsSupplier,
			IsCustomer: contact.IsCustomer,
			IsPbf:      contact.IsPBF,
			Name:       contact.Name,
			Address:    contact.Address,
			Phone:      contact.Phone,
			Email:      contact.Email,
			Notes:      contact.Notes,
			IsActive:   contact.IsActive,
			CreatedBy:  actor.userID(),
			UpdatedBy:  actor.userID(),
		})
		if err != nil {
			return err
		}

		contact.CreatedAt = created.CreatedAt
		contact.CreatedBy = actor.ref()
		contact.UpdatedAt = created.UpdatedAt
		contact.UpdatedBy = actor.ref()
		return s.recordAudit(ctx, tx, AuditEvent{
			CompanyID:   actor.CompanyID,
			ActorUserID: actor.userID(),
			Action:      domain.ActionCreate,
			Entity:      domain.EntityContact,
			EntityID:    &contact.ID,
			Changes:     contactAuditChanges(domain.Contact{}, contact),
		})
	})
	if err != nil {
		return domain.Contact{}, asDomainError(err)
	}
	return contact, nil
}

// contactAuditChanges describes what changed between two contacts.
func contactAuditChanges(before, after domain.Contact) map[string]any {
	changes := map[string]any{}
	change(changes, "isSupplier", before.IsSupplier, after.IsSupplier)
	change(changes, "isCustomer", before.IsCustomer, after.IsCustomer)
	change(changes, "isPBF", before.IsPBF, after.IsPBF)
	change(changes, "name", before.Name, after.Name)
	diffOptional(changes, "address", before.Address, after.Address)
	diffOptional(changes, "phone", before.Phone, after.Phone)
	diffOptional(changes, "email", before.Email, after.Email)
	diffOptional(changes, "notes", before.Notes, after.Notes)
	change(changes, "isActive", before.IsActive, after.IsActive)
	return changes
}
