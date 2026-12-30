package app

import (
	"encoding/json"
	"strings"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/platform/pagination"
)

// MasterInput is the editable part of a small master (product category, unit):
// a name and, on update, the active flag. A create ignores IsActive and starts
// the entry active.
type MasterInput struct {
	Name     string
	IsActive bool
}

// WarehouseInput is the editable part of a warehouse: name, the optional head
// (kepala gudang), and, on update, the active flag. isDefault is read-only.
type WarehouseInput struct {
	Name     string
	HeadName *string
	IsActive bool
}

// ListMastersInput is one page request of a small master. IsActive nil means "no
// filter".
type ListMastersInput struct {
	Limit    int
	Cursor   string
	Search   string
	IsActive *bool
}

// masterKeyset is the keyset of a small master's list: the pair (lower(name), id),
// because a name is unique per company but the sort must still be total. It is
// JSON before base64, so a name holding any character cannot break pagination.
type masterKeyset struct {
	Name string `json:"name"`
	ID   string `json:"id"`
}

// encodeMasterCursor builds the opaque cursor from the last row of a page.
func encodeMasterCursor(name string, id uuid.UUID) (string, error) {
	raw, err := json.Marshal(masterKeyset{Name: name, ID: id.String()})
	if err != nil {
		return "", err
	}
	return pagination.EncodeCursor(string(raw)), nil
}

// decodeMasterCursor reads the name and id of the previous page's last row.
func decodeMasterCursor(cursor string) (string, uuid.UUID, error) {
	decoded, err := pagination.DecodeCursor(cursor)
	if err != nil {
		return "", uuid.Nil, err
	}
	var parsed masterKeyset
	if err := json.Unmarshal([]byte(decoded), &parsed); err != nil {
		return "", uuid.Nil, err
	}
	id, err := uuid.Parse(parsed.ID)
	if err != nil {
		return "", uuid.Nil, err
	}
	return parsed.Name, id, nil
}

// masterListQuery turns a page request into the pieces every master list query
// needs: the keyset of the previous page, the search text, and the page size
// (one more than shown, to learn whether a next page exists).
func masterListQuery(in ListMastersInput) (afterName *string, afterID *uuid.UUID, search *string, pageSize int32, err error) {
	if in.Cursor != "" {
		name, id, decodeErr := decodeMasterCursor(in.Cursor)
		if decodeErr != nil {
			return nil, nil, nil, 0, domain.ErrValidation("cursor", "is not valid")
		}
		afterName, afterID = &name, &id
	}
	if value := strings.TrimSpace(in.Search); value != "" {
		search = &value
	}
	return afterName, afterID, search, int32(in.Limit + 1), nil
}

// masterAuditChanges describes what changed between two small master records. A
// create passes a zero before, so every set field is recorded as new.
func masterAuditChanges(before, after domain.MasterRecord) map[string]any {
	changes := map[string]any{}
	change(changes, "name", before.Name, after.Name)
	change(changes, "isActive", before.IsActive, after.IsActive)
	return changes
}

// warehouseAuditChanges describes a warehouse change. The default flag is never
// written through the API, so it is not a product-visible history field here.
func warehouseAuditChanges(before, after domain.Warehouse) map[string]any {
	changes := masterAuditChanges(before.MasterRecord, after.MasterRecord)
	diffOptional(changes, "headName", before.HeadName, after.HeadName)
	return changes
}

// masterAction reports whether an update also deactivated the entry, so the audit
// trail shows a deactivation and not only a field change.
func masterAction(before, after bool) string {
	if before && !after {
		return domain.ActionDeactivate
	}
	return domain.ActionUpdate
}
