package app

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/shopspring/decimal"

	"github.com/erwana32/apotekerza/internal/finance"
	"github.com/erwana32/apotekerza/internal/inventory/domain"
	"github.com/erwana32/apotekerza/internal/inventory/store"
	"github.com/erwana32/apotekerza/internal/inventory/store/gen"
	"github.com/erwana32/apotekerza/internal/platform/ids"
	"github.com/erwana32/apotekerza/internal/platform/money"
)

// IssueLine is one product to take out.
type IssueLine struct {
	ProductID uuid.UUID
	// Quantity is in the product's smallest unit.
	Quantity money.Quantity
}

// Issue is stock going out because of one document.
type Issue struct {
	CompanyID uuid.UUID
	// Date is the movement and journal date, a calendar date in Asia/Jakarta. It
	// also decides which batches are expired.
	Date       time.Time
	SourceType string
	SourceID   uuid.UUID
	// Description is the Indonesian text of the journal.
	Description string
	Lines       []IssueLine
}

// Issued is what an issue wrote.
type Issued struct {
	// Lines has the batches each line took, in the order of the lines.
	Lines [][]domain.Allocation
	// Journal is nil when the stock taken is worth nothing.
	Journal *finance.PostedJournal
}

// ReserveAndIssue takes the lines out of the company's default warehouse, first
// expired first out, and posts one journal (Harga Pokok Penjualan against
// Persediaan), all inside the caller's transaction. createdBy is nil for a
// system action. After an error the caller rolls the transaction back.
func ReserveAndIssue(ctx context.Context, tx pgx.Tx, issue Issue, createdBy *uuid.UUID) (Issued, error) {
	queries := store.New(tx)

	if err := requireReadCommitted(ctx, queries, "an issue"); err != nil {
		return Issued{}, err
	}

	productIDs, err := validateIssue(ctx, queries, issue)
	if err != nil {
		return Issued{}, err
	}
	warehouseID, err := queries.DefaultWarehouseID(ctx, issue.CompanyID)
	if err != nil {
		return Issued{}, fmt.Errorf("inventory: issue: %w", err)
	}
	stock, err := queries.ProductStock(ctx, issue.CompanyID, warehouseID, productIDs)
	if err != nil {
		return Issued{}, fmt.Errorf("inventory: issue: %w", err)
	}

	// Every line is allocated before anything is written.
	issued := Issued{Lines: make([][]domain.Allocation, len(issue.Lines))}
	for i, line := range issue.Lines {
		allocations, err := domain.Allocate(stock[line.ProductID], line.Quantity, issue.Date)
		if errors.Is(err, domain.ErrInsufficientStock) {
			return Issued{}, domain.InsufficientStock(line.ProductID)
		}
		if err != nil {
			return Issued{}, err
		}
		issued.Lines[i] = allocations
	}

	total := decimal.Zero
	for i, line := range issue.Lines {
		for _, allocation := range issued.Lines[i] {
			movementID, err := ids.New()
			if err != nil {
				return Issued{}, fmt.Errorf("inventory: issue: %w", err)
			}
			if err := queries.InsertMovement(ctx, gen.InsertMovementParams{
				ID: movementID, CompanyID: issue.CompanyID, WarehouseID: warehouseID,
				ProductID: line.ProductID, BatchID: allocation.BatchID,
				Quantity: allocation.Quantity.Neg(), BatchUnitCost: allocation.UnitCost,
				ValueAmount: allocation.Value.Neg(), Reason: reasonIssue, MovementDate: issue.Date,
				SourceType: issue.SourceType, SourceID: issue.SourceID, CreatedBy: createdBy,
			}); err != nil {
				return Issued{}, fmt.Errorf("inventory: insert movement: %w", err)
			}
			total = total.Add(allocation.Value.Decimal)
		}
	}

	// Posted last: other postings of the month wait for it.
	if total.IsZero() {
		return issued, nil
	}
	amount := money.Money{Decimal: total}
	journal, err := finance.PostJournal(ctx, tx, finance.JournalEntry{
		CompanyID: issue.CompanyID, EntryDate: issue.Date, Description: issue.Description,
		SourceType: issue.SourceType, SourceID: &issue.SourceID,
		Lines: []finance.JournalLine{
			{Account: finance.CostOfGoodsSold, Debit: amount},
			{Account: finance.Inventory, Credit: amount},
		},
	}, createdBy)
	if err != nil {
		return Issued{}, fmt.Errorf("inventory: post issue journal: %w", err)
	}
	issued.Journal = &journal
	return issued, nil
}

// validateIssue checks the document and its products, and returns the products.
// The quantities are checked by domain.Allocate.
func validateIssue(ctx context.Context, queries *store.Queries, issue Issue) ([]uuid.UUID, error) {
	if issue.CompanyID == uuid.Nil {
		return nil, domain.ErrValidation("companyId", "is required")
	}
	if issue.Date.IsZero() {
		return nil, domain.ErrValidation("date", "is required")
	}
	if err := domain.ValidateSource(issue.SourceType, issue.SourceID); err != nil {
		return nil, err
	}
	if len(issue.Lines) == 0 {
		return nil, domain.ErrValidation("lines", "at least one line is required")
	}
	productIDs := make([]uuid.UUID, len(issue.Lines))
	for i, line := range issue.Lines {
		productIDs[i] = line.ProductID
	}
	if _, err := queries.Products(ctx, productIDs); err != nil {
		return nil, fmt.Errorf("inventory: issue: %w", err)
	}
	return productIDs, nil
}

// requireReadCommitted refuses a stricter level: there the sums read after
// waiting for a lock would be those of before the wait, and two movements could
// take the same stock.
func requireReadCommitted(ctx context.Context, queries *store.Queries, what string) error {
	isolation, err := queries.GetTransactionIsolation(ctx)
	if err != nil {
		return fmt.Errorf("inventory: read isolation level: %w", err)
	}
	if isolation != "read committed" {
		return fmt.Errorf("inventory: %s needs a read committed transaction, not %s", what, isolation)
	}
	return nil
}
