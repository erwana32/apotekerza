package app

import (
	"context"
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
)

// Reversal takes back the stock one document received.
type Reversal struct {
	CompanyID uuid.UUID
	// Date is the movement and journal date, a calendar date in Asia/Jakarta,
	// not before the date of the receipt.
	Date time.Time
	// SourceType and SourceID name the document that received the stock.
	SourceType string
	SourceID   uuid.UUID
	// Description is the Indonesian text of the reversing journal.
	Description string
}

// Reversed is what a reversal wrote.
type Reversed struct {
	// Journal is nil when the receipt was worth nothing and posted none.
	Journal *finance.PostedJournal
}

// ReverseReceipt writes one negative movement per received movement, in the same
// batch and warehouse and with the same value, and reverses the receipt's
// journal, all inside the caller's transaction. It is refused with
// STOCK_ALREADY_USED when a batch has any other movement. createdBy is nil for a
// system action. After an error the caller rolls the transaction back.
func ReverseReceipt(ctx context.Context, tx pgx.Tx, reversal Reversal, createdBy *uuid.UUID) (Reversed, error) {
	queries := store.New(tx)
	if err := requireReadCommitted(ctx, queries, "a reversal"); err != nil {
		return Reversed{}, err
	}
	received, err := receivedMovements(ctx, queries, reversal)
	if err != nil {
		return Reversed{}, err
	}

	movementIDs := make([]uuid.UUID, len(received))
	batchIDs := make([]uuid.UUID, len(received))
	for i, movement := range received {
		movementIDs[i], batchIDs[i] = movement.ID, movement.BatchID
	}
	// The lock an issue takes: it waits for us, or we wait for it and then see
	// what it took.
	if _, err := queries.LockBatches(ctx, gen.LockBatchesParams{CompanyID: reversal.CompanyID, BatchIds: batchIDs}); err != nil {
		return Reversed{}, fmt.Errorf("inventory: lock batches: %w", err)
	}
	used, err := queries.ListUsedProducts(ctx, gen.ListUsedProductsParams{
		CompanyID: reversal.CompanyID, BatchIds: batchIDs, MovementIds: movementIDs,
	})
	if err != nil {
		return Reversed{}, fmt.Errorf("inventory: list used products: %w", err)
	}
	if len(used) > 0 {
		return Reversed{}, domain.StockAlreadyUsed(used[0])
	}

	total := decimal.Zero
	for _, movement := range received {
		id, err := ids.New()
		if err != nil {
			return Reversed{}, fmt.Errorf("inventory: reverse receipt: %w", err)
		}
		if err := queries.InsertMovement(ctx, gen.InsertMovementParams{
			ID: id, CompanyID: reversal.CompanyID, WarehouseID: movement.WarehouseID,
			ProductID: movement.ProductID, BatchID: movement.BatchID,
			Quantity: movement.Quantity.Neg(), BatchUnitCost: movement.BatchUnitCost,
			ValueAmount: movement.ValueAmount.Neg(), Reason: reasonReceiptReversal, MovementDate: reversal.Date,
			SourceType: reversal.SourceType, SourceID: reversal.SourceID, CreatedBy: createdBy,
			ReversesMovementID: &movement.ID,
		}); err != nil {
			return Reversed{}, fmt.Errorf("inventory: insert movement: %w", err)
		}
		total = total.Add(movement.ValueAmount)
	}

	// Posted last: other postings of the month wait for it.
	journalIDs, err := queries.ListSourceJournalIDs(ctx, gen.ListSourceJournalIDsParams{
		CompanyID: reversal.CompanyID, SourceType: reversal.SourceType, SourceID: reversal.SourceID,
	})
	if err != nil {
		return Reversed{}, fmt.Errorf("inventory: find receipt journal: %w", err)
	}
	// A receipt posts one journal, or none when it is worth nothing. Anything
	// else means the ledger does not match the stock book.
	want := 1
	if total.IsZero() {
		want = 0
	}
	if len(journalIDs) != want {
		return Reversed{}, fmt.Errorf("inventory: receipt has %d journals, want %d", len(journalIDs), want)
	}
	if want == 0 {
		return Reversed{}, nil
	}
	journal, err := finance.ReverseJournal(ctx, tx, reversal.CompanyID, journalIDs[0], reversal.Date, reversal.Description, createdBy)
	if err != nil {
		return Reversed{}, fmt.Errorf("inventory: reverse receipt journal: %w", err)
	}
	return Reversed{Journal: &journal}, nil
}

// receivedMovements checks the reversal and returns what it takes back.
func receivedMovements(ctx context.Context, queries *store.Queries, reversal Reversal) ([]gen.ListReceiptMovementsRow, error) {
	if reversal.CompanyID == uuid.Nil {
		return nil, domain.ErrValidation("companyId", "is required")
	}
	if reversal.Date.IsZero() {
		return nil, domain.ErrValidation("date", "is required")
	}
	if err := domain.ValidateSource(reversal.SourceType, reversal.SourceID); err != nil {
		return nil, err
	}
	received, err := queries.ListReceiptMovements(ctx, gen.ListReceiptMovementsParams{
		CompanyID: reversal.CompanyID, SourceType: reversal.SourceType, SourceID: reversal.SourceID,
	})
	if err != nil {
		return nil, fmt.Errorf("inventory: list receipt movements: %w", err)
	}
	if len(received) == 0 {
		return nil, domain.ErrValidation("sourceId", "has no received stock")
	}
	// Both are calendar dates, so their ISO forms order correctly in any zone.
	day := reversal.Date.Format(time.DateOnly)
	for _, movement := range received {
		if day < movement.MovementDate.Format(time.DateOnly) {
			return nil, domain.ErrValidation("date", "must not be before the date of the receipt")
		}
	}
	return received, nil
}
