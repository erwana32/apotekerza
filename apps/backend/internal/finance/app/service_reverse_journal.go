package app

import (
	"context"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/erwana32/apotekerza/internal/finance/domain"
	"github.com/erwana32/apotekerza/internal/finance/store"
	"github.com/erwana32/apotekerza/internal/finance/store/gen"
)

// ReverseJournal writes, inside the caller's transaction, a journal that swaps
// debit and credit of the original on the same accounts. It keeps the source
// document and points back to the original, which stays untouched.
func ReverseJournal(ctx context.Context, tx pgx.Tx, companyID, entryID uuid.UUID, entryDate time.Time, description string, postedBy *uuid.UUID) (PostedJournal, error) {
	queries := store.New(tx)
	original, err := queries.JournalEntryByID(ctx, companyID, entryID)
	if err != nil {
		return PostedJournal{}, err
	}
	if err := domain.ValidateReversal(original, entryDate, description); err != nil {
		return PostedJournal{}, err
	}
	rows, err := queries.ListJournalLines(ctx, entryID)
	if err != nil {
		return PostedJournal{}, fmt.Errorf("finance: list journal lines: %w", err)
	}
	lines := make([]gen.InsertJournalLineParams, len(rows))
	for i, row := range rows {
		lines[i] = gen.InsertJournalLineParams{
			AccountID:   row.AccountID,
			DebitAmount: row.CreditAmount, CreditAmount: row.DebitAmount,
			Description: row.Description,
		}
	}
	var sourceType *string
	if original.SourceType != "" {
		sourceType = &original.SourceType
	}
	return writeJournal(ctx, queries, gen.InsertJournalEntryParams{
		CompanyID: companyID, EntryDate: entryDate, Description: description,
		SourceType: sourceType, SourceID: original.SourceID,
		ReversesEntryID: &entryID, PostedBy: postedBy,
	}, lines)
}
