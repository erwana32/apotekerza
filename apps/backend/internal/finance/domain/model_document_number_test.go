package domain

import (
	"testing"
	"time"
)

func TestJournalNumber_FormatsMonthAndSequence(t *testing.T) {
	date := time.Date(2027, 1, 31, 0, 0, 0, 0, time.UTC)
	for sequence, want := range map[int32]string{
		1:      "JU/2027/01/00001",
		99999:  "JU/2027/01/99999",
		100000: "JU/2027/01/100000",
	} {
		if got := JournalNumber(date, sequence); got != want {
			t.Errorf("JournalNumber(%d) = %s, want %s", sequence, got, want)
		}
	}
	if got, want := JournalPeriod(date), time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC); !got.Equal(want) {
		t.Errorf("JournalPeriod = %s, want %s", got, want)
	}
}
