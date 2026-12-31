package domain

import (
	"time"

	"github.com/google/uuid"
)

// PostedEntry is the part of a written journal that reversing it needs.
type PostedEntry struct {
	EntryDate       time.Time
	SourceType      string
	SourceID        *uuid.UUID
	ReversesEntryID *uuid.UUID
}

// ValidateReversal enforces the rules for reversing original on entryDate.
// Whether it was already reversed is left to the database.
func ValidateReversal(original PostedEntry, entryDate time.Time, description string) error {
	if original.ReversesEntryID != nil {
		return ErrJournalNotReversible
	}
	if entryDate.IsZero() {
		return ErrValidation("entryDate", "is required")
	}
	if calendarDate(entryDate).Before(calendarDate(original.EntryDate)) {
		return ErrValidation("entryDate", "must not be before the date of the journal it reverses")
	}
	return validateDescription("description", description)
}

func calendarDate(t time.Time) time.Time {
	year, month, day := t.Date()
	return time.Date(year, month, day, 0, 0, 0, 0, time.UTC)
}
