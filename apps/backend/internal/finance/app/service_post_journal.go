// Package app holds the finance use cases.
package app

import (
	"context"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/erwana32/apotekerza/internal/finance/domain"
	"github.com/erwana32/apotekerza/internal/finance/store"
	"github.com/erwana32/apotekerza/internal/finance/store/gen"
)

// PostJournal writes a balanced journal inside the caller's transaction, so it
// commits or rolls back together with the document that caused it. postedBy is
// the user of the request, or nil for a system action.
//
// Postings of one company and month wait for each other from here until the
// transaction ends, so a caller posts as late in its transaction as it can.
func PostJournal(ctx context.Context, tx pgx.Tx, entry domain.JournalEntry, postedBy *uuid.UUID) (PostedJournal, error) {
	if err := domain.ValidateJournal(entry); err != nil {
		return PostedJournal{}, err
	}
	queries := store.New(tx)

	keys := make([]domain.SystemKey, len(entry.Lines))
	for i, line := range entry.Lines {
		keys[i] = line.Account
	}
	accounts, err := queries.AccountIDs(ctx, entry.CompanyID, keys)
	if err != nil {
		return PostedJournal{}, fmt.Errorf("finance: post journal: %w", err)
	}
	for _, key := range keys {
		if _, found := accounts[key]; !found {
			return PostedJournal{}, domain.ErrAccountNotFound
		}
	}

	var sourceType *string
	if entry.SourceType != "" {
		sourceType = &entry.SourceType
	}
	lines := make([]gen.InsertJournalLineParams, len(entry.Lines))
	for i, line := range entry.Lines {
		lines[i] = gen.InsertJournalLineParams{
			AccountID:   accounts[line.Account],
			DebitAmount: line.Debit.Decimal, CreditAmount: line.Credit.Decimal,
			Description: line.Description,
		}
	}
	return writeJournal(ctx, queries, gen.InsertJournalEntryParams{
		CompanyID: entry.CompanyID, EntryDate: entry.EntryDate, Description: entry.Description,
		SourceType: sourceType, SourceID: entry.SourceID, PostedBy: postedBy,
	}, lines)
}
