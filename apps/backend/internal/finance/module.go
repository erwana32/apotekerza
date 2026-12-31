// Package finance is the public interface of the finance module. Other modules
// import only this package; it is their way in (ADR-0001).
package finance

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/erwana32/apotekerza/internal/finance/app"
	"github.com/erwana32/apotekerza/internal/finance/domain"
)

// The types below are aliases: callers use finance.JournalEntry without
// importing this module's domain/ or app/ packages.
type (
	JournalEntry  = domain.JournalEntry
	JournalLine   = domain.JournalLine
	SystemKey     = domain.SystemKey
	PostedJournal = app.PostedJournal
)

// The accounts code can post to.
const (
	Cash            = domain.Cash
	Inventory       = domain.Inventory
	AccountsPayable = domain.AccountsPayable
	VATOutput       = domain.VATOutput
	SalesRevenue    = domain.SalesRevenue
	CostOfGoodsSold = domain.CostOfGoodsSold
)

var (
	// ErrJournalUnbalanced matches JOURNAL_UNBALANCED with errors.Is.
	ErrJournalUnbalanced = domain.ErrJournalUnbalanced
	// ErrAccountNotFound matches ACCOUNT_NOT_FOUND with errors.Is.
	ErrAccountNotFound = domain.ErrAccountNotFound
	// ErrJournalNotFound matches JOURNAL_NOT_FOUND with errors.Is.
	ErrJournalNotFound = domain.ErrJournalNotFound
	// ErrJournalAlreadyReversed matches JOURNAL_ALREADY_REVERSED with errors.Is.
	ErrJournalAlreadyReversed = domain.ErrJournalAlreadyReversed
	// ErrJournalNotReversible matches JOURNAL_NOT_REVERSIBLE with errors.Is.
	ErrJournalNotReversible = domain.ErrJournalNotReversible
)

// PostJournal writes a balanced journal inside the caller's transaction.
// postedBy is the user of the request, or nil for a system action. Post as late
// in the transaction as possible: other postings of the month wait for it.
//
// entry.EntryDate is read as a calendar date in its own location, so pass the
// date in Asia/Jakarta: a UTC time between 00:00 and 07:00 WIB is still the
// previous day, possibly in the previous month's numbering.
func PostJournal(ctx context.Context, tx pgx.Tx, entry JournalEntry, postedBy *uuid.UUID) (PostedJournal, error) {
	return app.PostJournal(ctx, tx, entry, postedBy)
}

// ReverseJournal writes a journal that reverses entryID, inside the caller's
// transaction. entryDate is normally the day of the void, as a calendar date in
// Asia/Jakarta (see PostJournal). After an error the caller rolls the
// transaction back.
func ReverseJournal(ctx context.Context, tx pgx.Tx, companyID, entryID uuid.UUID, entryDate time.Time, description string, postedBy *uuid.UUID) (PostedJournal, error) {
	return app.ReverseJournal(ctx, tx, companyID, entryID, entryDate, description, postedBy)
}
