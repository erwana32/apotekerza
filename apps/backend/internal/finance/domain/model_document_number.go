package domain

import (
	"fmt"
	"time"
)

// JournalPeriod is the first day of the month of an entry date, the key of the
// number counter.
func JournalPeriod(entryDate time.Time) time.Time {
	year, month, _ := entryDate.Date()
	return time.Date(year, month, 1, 0, 0, 0, 0, time.UTC)
}

// JournalNumber formats a document number, JU/YYYY/MM/NNNNN. A month with more
// than 99999 journals gets a longer number, never a shortened one.
func JournalNumber(entryDate time.Time, sequence int32) string {
	return fmt.Sprintf("JU/%s/%05d", entryDate.Format("2006/01"), sequence)
}
