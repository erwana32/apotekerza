package app

import (
	"context"
	"fmt"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/finance/domain"
	"github.com/erwana32/apotekerza/internal/finance/store"
	"github.com/erwana32/apotekerza/internal/finance/store/gen"
	"github.com/erwana32/apotekerza/internal/platform/ids"
)

// PostedJournal identifies a journal that was written.
type PostedJournal struct {
	ID             uuid.UUID
	DocumentNumber string
}

// writeJournal numbers the journal and inserts it with its lines. The caller has
// validated it. It sets the ids and the number; header carries the rest, and each
// line its account and amounts.
func writeJournal(ctx context.Context, queries *store.Queries, header gen.InsertJournalEntryParams, lines []gen.InsertJournalLineParams) (PostedJournal, error) {
	id, err := ids.New()
	if err != nil {
		return PostedJournal{}, fmt.Errorf("finance: write journal: %w", err)
	}
	sequence, err := queries.NextJournalNumber(ctx, gen.NextJournalNumberParams{
		CompanyID: header.CompanyID, Period: domain.JournalPeriod(header.EntryDate),
	})
	if err != nil {
		return PostedJournal{}, fmt.Errorf("finance: next journal number: %w", err)
	}
	header.ID = id
	header.DocumentNumber = domain.JournalNumber(header.EntryDate, sequence)
	if err := queries.InsertEntry(ctx, header); err != nil {
		return PostedJournal{}, err
	}
	for i, line := range lines {
		if line.ID, err = ids.New(); err != nil {
			return PostedJournal{}, fmt.Errorf("finance: write journal: %w", err)
		}
		line.CompanyID, line.JournalEntryID, line.LineNo = header.CompanyID, id, int32(i+1)
		if err := queries.InsertJournalLine(ctx, line); err != nil {
			return PostedJournal{}, fmt.Errorf("finance: insert journal line: %w", err)
		}
	}
	return PostedJournal{ID: id, DocumentNumber: header.DocumentNumber}, nil
}
