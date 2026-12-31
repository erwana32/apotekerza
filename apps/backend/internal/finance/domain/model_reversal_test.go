package domain

import (
	"errors"
	"testing"
	"time"

	"github.com/google/uuid"
)

func TestValidateReversal(t *testing.T) {
	day := time.Date(2026, 12, 31, 0, 0, 0, 0, time.UTC)
	reversal := uuid.New()
	cases := []struct {
		name        string
		original    PostedEntry
		date        time.Time
		description string
		code        string
	}{
		{"same day", PostedEntry{EntryDate: day}, day.Add(23 * time.Hour), "Void", ""},
		{"later day", PostedEntry{EntryDate: day}, day.AddDate(0, 0, 1), "Void", ""},
		{"a reversal", PostedEntry{EntryDate: day, ReversesEntryID: &reversal}, day, "Void", "JOURNAL_NOT_REVERSIBLE"},
		{"earlier day", PostedEntry{EntryDate: day}, day.AddDate(0, 0, -1), "Void", "VALIDATION_FAILED"},
		{"no date", PostedEntry{EntryDate: day}, time.Time{}, "Void", "VALIDATION_FAILED"},
		{"no description", PostedEntry{EntryDate: day}, day, "", "VALIDATION_FAILED"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			err := ValidateReversal(tc.original, tc.date, tc.description)
			if tc.code == "" {
				if err != nil {
					t.Fatalf("error = %v, want none", err)
				}
				return
			}
			var domainErr *Error
			if !errors.As(err, &domainErr) || domainErr.Code() != tc.code {
				t.Fatalf("error = %v, want %s", err, tc.code)
			}
		})
	}
}
