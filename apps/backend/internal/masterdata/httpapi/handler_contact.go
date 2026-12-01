package httpapi

import (
	"context"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/platform/http/gen"
)

// ListContacts returns one page ordered by name, case-insensitively.
func (h *Handler) ListContacts(ctx context.Context, request gen.ListContactsRequestObject) (gen.ListContactsResponseObject, error) {
	page, err := h.module.Service().ListContacts(ctx, contactListInput(request.Params))
	if err != nil {
		return nil, err
	}
	items := make([]gen.Contact, 0, len(page.Items))
	for _, contact := range page.Items {
		items = append(items, toAPIContact(contact))
	}
	return gen.ListContacts200JSONResponse(gen.ContactList{Items: items, NextCursor: page.NextCursor}), nil
}

// CreateContact creates a supplier, a customer, or both.
func (h *Handler) CreateContact(ctx context.Context, request gen.CreateContactRequestObject) (gen.CreateContactResponseObject, error) {
	if request.Body == nil {
		return nil, domain.ErrValidation("body", "is required")
	}
	actor, err := actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	created, err := h.module.Service().CreateContact(ctx, actor, contactInput(request.Body))
	if err != nil {
		return nil, err
	}
	return gen.CreateContact201JSONResponse(toAPIContact(created)), nil
}

// GetContact returns one contact.
func (h *Handler) GetContact(ctx context.Context, request gen.GetContactRequestObject) (gen.GetContactResponseObject, error) {
	contact, err := h.module.Service().GetContact(ctx, uuidValue(request.ContactId))
	if err != nil {
		return nil, err
	}
	return gen.GetContact200JSONResponse(toAPIContact(contact)), nil
}

// UpdateContact replaces the editable fields. Deactivation is isActive false.
func (h *Handler) UpdateContact(ctx context.Context, request gen.UpdateContactRequestObject) (gen.UpdateContactResponseObject, error) {
	if request.Body == nil {
		return nil, domain.ErrValidation("body", "is required")
	}
	actor, err := actorFrom(ctx)
	if err != nil {
		return nil, err
	}
	updated, err := h.module.Service().UpdateContact(ctx, actor, uuidValue(request.ContactId), updateContactInput(request.Body))
	if err != nil {
		return nil, err
	}
	return gen.UpdateContact200JSONResponse(toAPIContact(updated)), nil
}
