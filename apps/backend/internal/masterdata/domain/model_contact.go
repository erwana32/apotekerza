package domain

import (
	"regexp"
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

// contactPhonePattern is an Indonesian mobile number written with digits only:
// it starts with 08 and has 10 to 13 digits in all.
var contactPhonePattern = regexp.MustCompile(`^08[0-9]{8,11}$`)

// ValidateContact enforces that a contact has a name and at least one role, that
// only a supplier can be a PBF, and that a phone number, when given, is an
// Indonesian mobile number (08, 10 to 13 digits). The migration repeats the role
// CHECKs; the phone rule is not a CHECK, so older rows with another format stay
// readable and are corrected the next time they are edited.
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
	if c.Phone != nil && !contactPhonePattern.MatchString(*c.Phone) {
		return ErrValidation("phone", "must be digits only, start with 08, and have 10 to 13 digits")
	}
	return nil
}
