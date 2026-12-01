package domain

import (
	"strings"
	"time"

	"github.com/google/uuid"
)

// Contact is a supplier (including PBF), a customer, or both. Patients and
// doctors are not contacts: they belong to pharmacy. It is deactivated through
// IsActive false, never deleted.
type Contact struct {
	ID         uuid.UUID
	IsSupplier bool
	IsCustomer bool
	// IsPBF marks a Pedagang Besar Farmasi. Only a supplier can be a PBF.
	IsPBF     bool
	Name      string
	Address   *string
	Phone     *string
	Email     *string
	Notes     *string
	IsActive  bool
	CreatedAt time.Time
	CreatedBy *UserRef
	UpdatedAt time.Time
	UpdatedBy *UserRef
}

// ValidateContact enforces that a contact has a name and at least one role, and
// that only a supplier can be a PBF. The migration repeats the same CHECKs.
func ValidateContact(c Contact) error {
	if strings.TrimSpace(c.Name) == "" {
		return ErrValidation("name", "must not be blank")
	}
	if !c.IsSupplier && !c.IsCustomer {
		return ErrValidation("role", "a contact must be a supplier, a customer, or both")
	}
	if c.IsPBF && !c.IsSupplier {
		return ErrValidation("isPbf", "a PBF must also be a supplier")
	}
	return nil
}
