// Package ids generates and parses UUIDv7 identifiers.
package ids

import (
	"fmt"

	"github.com/google/uuid"
)

// DefaultCompanyID is the fixed id of the first pharmacy (company). The
// masterdata migration seeds masterdata_companies with exactly this id, and
// cmd/createadmin uses it when no -company is given. It is not configuration:
// a fixed value means two environments can never disagree and a typo cannot
// split the data. A branch (cabang) is a child company with its own id; this one
// only names the first pharmacy (ADR-0001). See docs/modules/masterdata.md,
// "Default company id". It never changes once an environment uses it.
var DefaultCompanyID = uuid.MustParse("0193b7a0-0000-7000-8000-000000000002")

// New returns a time-ordered UUIDv7.
func New() (uuid.UUID, error) {
	id, err := uuid.NewV7()
	if err != nil {
		return uuid.Nil, fmt.Errorf("ids: generate v7: %w", err)
	}
	return id, nil
}

// Parse validates and parses a UUID string.
func Parse(value string) (uuid.UUID, error) {
	id, err := uuid.Parse(value)
	if err != nil {
		return uuid.Nil, fmt.Errorf("ids: parse %q: %w", value, err)
	}
	return id, nil
}
