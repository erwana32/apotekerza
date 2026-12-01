package app

import (
	"context"
	"encoding/json"
	"strings"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/masterdata/store"
	"github.com/erwana32/apotekerza/internal/masterdata/store/gen"
	"github.com/erwana32/apotekerza/internal/platform/pagination"
)

// GetContact returns one contact.
func (s *Service) GetContact(ctx context.Context, contactID uuid.UUID) (domain.Contact, error) {
	contact, err := store.New(s.pool).GetContactByID(ctx, contactID)
	if err != nil {
		return domain.Contact{}, asDomainError(contactStoreError(err))
	}
	return contact, nil
}

// ListContactsInput is one page request of the contact list. Every filter is
// optional; nil means "no filter".
type ListContactsInput struct {
	Limit      int
	Cursor     string
	Search     string
	IsSupplier *bool
	IsCustomer *bool
	IsActive   *bool
}

// ContactPage is one page of contacts plus the cursor for the next page.
type ContactPage struct {
	Items      []domain.Contact
	NextCursor *string
}

// ListContacts returns one page ordered by name, case-insensitively. A contact
// name is not unique, so the keyset is the pair (lower(name), id).
func (s *Service) ListContacts(ctx context.Context, in ListContactsInput) (ContactPage, error) {
	var afterName *string
	var afterID *uuid.UUID
	if in.Cursor != "" {
		name, id, err := decodeContactCursor(in.Cursor)
		if err != nil {
			return ContactPage{}, domain.ErrValidation("cursor", "is not valid")
		}
		afterName = &name
		afterID = &id
	}
	var search *string
	if strings.TrimSpace(in.Search) != "" {
		value := strings.TrimSpace(in.Search)
		search = &value
	}

	rows, err := store.New(s.pool).ListContacts(ctx, gen.ListContactsParams{
		Search:     search,
		IsSupplier: in.IsSupplier,
		IsCustomer: in.IsCustomer,
		IsActive:   in.IsActive,
		AfterName:  afterName,
		AfterID:    afterID,
		PageSize:   int32(in.Limit + 1),
	})
	if err != nil {
		return ContactPage{}, asDomainError(err)
	}

	page := ContactPage{}
	if len(rows) > in.Limit {
		rows = rows[:in.Limit]
		cursor, err := encodeContactCursor(rows[len(rows)-1])
		if err != nil {
			return ContactPage{}, asDomainError(err)
		}
		page.NextCursor = &cursor
	}
	page.Items = rows
	return page, nil
}

// contactCursor is the keyset of the contact list. It is JSON before base64 so
// a name containing the separator cannot break pagination.
type contactCursor struct {
	Name string `json:"name"`
	ID   string `json:"id"`
}

// encodeContactCursor builds the opaque cursor from the last contact of a page.
func encodeContactCursor(contact domain.Contact) (string, error) {
	raw, err := json.Marshal(contactCursor{Name: contact.Name, ID: contact.ID.String()})
	if err != nil {
		return "", err
	}
	return pagination.EncodeCursor(string(raw)), nil
}

// decodeContactCursor reads the name and id of the previous page's last row.
func decodeContactCursor(cursor string) (string, uuid.UUID, error) {
	decoded, err := pagination.DecodeCursor(cursor)
	if err != nil {
		return "", uuid.Nil, err
	}
	var parsed contactCursor
	if err := json.Unmarshal([]byte(decoded), &parsed); err != nil {
		return "", uuid.Nil, err
	}
	contactID, err := uuid.Parse(parsed.ID)
	if err != nil {
		return "", uuid.Nil, err
	}
	return parsed.Name, contactID, nil
}
