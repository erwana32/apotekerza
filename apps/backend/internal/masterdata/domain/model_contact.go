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

// contactEmailPattern is a plain address: a local part of letters, digits, and the
// separators . _ % + - (never first, last, or doubled), an @, dotted domain labels,
// and a top-level domain of at least two letters. It is deliberately not the full
// RFC grammar: it accepts what a pharmacy writes on a business card.
var contactEmailPattern = regexp.MustCompile(
	`^[A-Za-z0-9]+([._%+-][A-Za-z0-9]+)*@([A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$`,
)

// maxEmailLength is the longest address that exists (RFC 5321).
const maxEmailLength = 254

// ValidateContact enforces that a contact has a name and at least one role, that
// only a supplier can be a PBF, and that a phone number, when given, is an
// Indonesian mobile number (08, 10 to 13 digits), and that an email, when given, is
// a plain address. The migration repeats the role
// CHECKs; the phone and email rules are not CHECKs, so older rows with another format stay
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
	if c.Email != nil && (len(*c.Email) > maxEmailLength || !contactEmailPattern.MatchString(*c.Email)) {
		return ErrValidation("email", "must be an address such as name@example.id")
	}
	return nil
}
