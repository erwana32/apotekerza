package domain

import (
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
)

// maxMasterNameLength is the longest name of a small master (product category,
// unit); the migration repeats it as a CHECK.
const maxMasterNameLength = 60

// NormalizeMasterName trims a master name. The service stores the trimmed value,
// which is what makes the case-insensitive unique index meaningful.
func NormalizeMasterName(name string) string {
	return strings.TrimSpace(name)
}

// ValidateMasterName enforces the rule both small masters share: a trimmed name
// of 1 to 60 characters.
func ValidateMasterName(name string) error {
	if name == "" || strings.TrimSpace(name) == "" {
		return ErrValidation("name", "must not be blank")
	}
	if name != strings.TrimSpace(name) {
		return ErrValidation("name", "must not have leading or trailing spaces")
	}
	if utf8.RuneCountInString(name) > maxMasterNameLength {
		return ErrValidation("name", "must be at most 60 characters")
	}
	return nil
}

// MasterRecord holds the fields every small master has. ProductCategory and Unit
// embed it, so the shape and the rules exist once. It is exported so the store
// can build a ProductCategory or a Unit from a row.
type MasterRecord struct {
	ID        uuid.UUID
	CompanyID uuid.UUID
	Name      string
	IsActive  bool
	CreatedAt time.Time
	CreatedBy *UserRef
	UpdatedAt time.Time
	UpdatedBy *UserRef
}

// MasterRef is an entry of a small master as the service checks the ids of a
// product request against it: whether the id exists in the company and whether
// it is still active.
type MasterRef struct {
	ID       uuid.UUID
	Name     string
	IsActive bool
}
