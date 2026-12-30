package domain

import (
	"github.com/google/uuid"
)

// Rack is an entry of the rack master (Rak): a name and an active flag, with no
// relation to a warehouse (decided 2026-12-03). A product has zero or one rack;
// a rack is deactivated, never deleted.
type Rack struct {
	MasterRecord
}

// RackRef is a rack as the API and the product show it: the id is written, both
// id and current name are read (a rename changes every later read).
type RackRef struct {
	ID   uuid.UUID
	Name string
}

// ValidateRack enforces the name rule of the small master.
func ValidateRack(r Rack) error {
	return ValidateMasterName(r.Name)
}

// RackName returns the name of an optional rack, for the product audit trail.
func RackName(ref *RackRef) *string {
	if ref == nil {
		return nil
	}
	return &ref.Name
}
