// Package store is the data access of the finance module.
package store

import (
	"context"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/erwana32/apotekerza/internal/finance/domain"
	"github.com/erwana32/apotekerza/internal/finance/store/gen"
)

// Queries wraps the sqlc code of the module.
type Queries struct{ *gen.Queries }

// New returns the queries on db, which is the caller's transaction for a posting.
func New(db gen.DBTX) *Queries { return &Queries{gen.New(db)} }

// AccountIDs returns the company's account id for each of the keys that has one.
func (q *Queries) AccountIDs(ctx context.Context, companyID uuid.UUID, keys []domain.SystemKey) (map[domain.SystemKey]uuid.UUID, error) {
	names := make([]string, len(keys))
	for i, key := range keys {
		names[i] = string(key)
	}
	rows, err := q.ListAccountsBySystemKeys(ctx, gen.ListAccountsBySystemKeysParams{CompanyID: companyID, SystemKeys: names})
	if err != nil {
		return nil, fmt.Errorf("store: list accounts by system key: %w", err)
	}
	accounts := make(map[domain.SystemKey]uuid.UUID, len(rows))
	for _, row := range rows {
		if row.SystemKey != nil {
			accounts[domain.SystemKey(*row.SystemKey)] = row.ID
		}
	}
	return accounts, nil
}

// reversedOnceKey is the unique constraint behind "reversed at most once". Go
// matches it, so an integration test covers it.
const reversedOnceKey = "account_journal_entries_reverses_entry_id_key"

// JournalEntryByID reads one journal of the company.
func (q *Queries) JournalEntryByID(ctx context.Context, companyID, entryID uuid.UUID) (domain.PostedEntry, error) {
	row, err := q.GetJournalEntryByID(ctx, gen.GetJournalEntryByIDParams{ID: entryID, CompanyID: companyID})
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.PostedEntry{}, domain.ErrJournalNotFound
	}
	if err != nil {
		return domain.PostedEntry{}, fmt.Errorf("store: get journal entry: %w", err)
	}
	entry := domain.PostedEntry{EntryDate: row.EntryDate, SourceID: row.SourceID, ReversesEntryID: row.ReversesEntryID}
	if row.SourceType != nil {
		entry.SourceType = *row.SourceType
	}
	return entry, nil
}

// InsertEntry writes a journal header and maps a second reversal to
// domain.ErrJournalAlreadyReversed.
func (q *Queries) InsertEntry(ctx context.Context, params gen.InsertJournalEntryParams) error {
	err := q.InsertJournalEntry(ctx, params)
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.ConstraintName == reversedOnceKey {
		return domain.ErrJournalAlreadyReversed
	}
	if err != nil {
		return fmt.Errorf("store: insert journal entry: %w", err)
	}
	return nil
}
