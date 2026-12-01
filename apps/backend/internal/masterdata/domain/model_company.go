package domain

import (
	"strings"
	"time"

	"github.com/google/uuid"
)

// Company is the pharmacy. Version 1 has one row, the default company
// (ids.DefaultCompanyID); a branch (cabang) is a child row through ParentID, so
// a company never points at itself. The licence number is the pharmacy's SIA;
// the APJ's name, SIPA, and STRA are kept here because version 1 has one APJ per
// pharmacy. All four are optional so an old placeholder row can exist before the
// real values are entered.
type Company struct {
	ID                   uuid.UUID
	ParentID             *uuid.UUID
	Name                 string
	LicenceNumber        *string
	PharmacistInCharge   *string
	PharmacistSIPANumber *string
	PharmacistSTRANumber *string
	Address              *string
	Phone                *string
	Email                *string
	IsActive             bool
	CreatedAt            time.Time
	CreatedBy            *UserRef
	UpdatedAt            time.Time
	UpdatedBy            *UserRef
}

// ValidateCompany enforces the company rules that do not need the database: a
// name, a parent that is not the company itself, and no blank optional field.
func ValidateCompany(c Company) error {
	if strings.TrimSpace(c.Name) == "" {
		return ErrValidation("name", "must not be blank")
	}
	if c.ParentID != nil && *c.ParentID == c.ID {
		return ErrValidation("parentId", "a company cannot be its own parent")
	}
	for _, field := range []struct {
		name  string
		value *string
	}{
		{"licenceNumber", c.LicenceNumber},
		{"pharmacistInCharge", c.PharmacistInCharge},
		{"pharmacistSipaNumber", c.PharmacistSIPANumber},
		{"pharmacistStraNumber", c.PharmacistSTRANumber},
	} {
		if field.value != nil && strings.TrimSpace(*field.value) == "" {
			return ErrValidation(field.name, "must not be blank when present")
		}
	}
	return nil
}
