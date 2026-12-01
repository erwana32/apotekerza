package store

import (
	"context"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/masterdata/store/gen"
)

var (
	// ErrContactNotFound is returned when no contact matches the lookup.
	ErrContactNotFound = errors.New("masterdata: contact not found")
)

// GetContactByID fetches a contact. A missing row is ErrContactNotFound.
func (q *Queries) GetContactByID(ctx context.Context, id uuid.UUID) (domain.Contact, error) {
	row, err := q.Queries.GetContactByID(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Contact{}, fmt.Errorf("store: contact %s: %w", id, ErrContactNotFound)
	}
	if err != nil {
		return domain.Contact{}, fmt.Errorf("store: get contact by id: %w", err)
	}
	return contactFromRow(row.MasterdataContact, row.CreatedByName, row.UpdatedByName), nil
}

// ListContacts returns one page ordered by lower(name), id. The caller passes
// PageSize one larger than the page it shows and the last name/id of the
// previous page for the next page.
func (q *Queries) ListContacts(ctx context.Context, params gen.ListContactsParams) ([]domain.Contact, error) {
	rows, err := q.Queries.ListContacts(ctx, params)
	if err != nil {
		return nil, fmt.Errorf("store: list contacts: %w", err)
	}
	contacts := make([]domain.Contact, 0, len(rows))
	for _, row := range rows {
		contacts = append(contacts, contactFromRow(row.MasterdataContact, row.CreatedByName, row.UpdatedByName))
	}
	return contacts, nil
}

// InsertContact creates a contact.
func (q *Queries) InsertContact(ctx context.Context, params gen.InsertContactParams) (domain.Contact, error) {
	row, err := q.Queries.InsertContact(ctx, params)
	if err != nil {
		return domain.Contact{}, fmt.Errorf("store: insert contact: %w", err)
	}
	return contactFromRow(row, nil, nil), nil
}

// UpdateContact writes every editable column and returns the stored row.
func (q *Queries) UpdateContact(ctx context.Context, params gen.UpdateContactParams) (domain.Contact, error) {
	row, err := q.Queries.UpdateContact(ctx, params)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Contact{}, fmt.Errorf("store: contact %s: %w", params.ID, ErrContactNotFound)
	}
	if err != nil {
		return domain.Contact{}, fmt.Errorf("store: update contact: %w", err)
	}
	return contactFromRow(row, nil, nil), nil
}

// contactFromRow converts a stored row to the domain type.
func contactFromRow(row gen.MasterdataContact, createdByName, updatedByName *string) domain.Contact {
	return domain.Contact{
		ID:         row.ID,
		IsSupplier: row.IsSupplier,
		IsCustomer: row.IsCustomer,
		IsPBF:      row.IsPbf,
		Name:       row.Name,
		Address:    row.Address,
		Phone:      row.Phone,
		Email:      row.Email,
		Notes:      row.Notes,
		IsActive:   row.IsActive,
		CreatedAt:  row.CreatedAt,
		CreatedBy:  userRefFromRow(row.CreatedBy, createdByName),
		UpdatedAt:  row.UpdatedAt,
		UpdatedBy:  userRefFromRow(row.UpdatedBy, updatedByName),
	}
}
