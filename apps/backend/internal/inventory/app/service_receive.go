// Package app holds the inventory use cases.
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
	"github.com/erwana32/apotekerza/internal/platform/money"
)

// The values of stock_movements.reason.
const (
	reasonReceipt = "receipt"
	reasonIssue   = "issue"

	reasonReceiptReversal = "receipt_reversal"
)

// Receipt is stock coming in because of one document.
type Receipt struct {
	CompanyID uuid.UUID
	// Date is the movement and journal date, a calendar date in Asia/Jakarta.
	Date time.Time
	// SourceType and SourceID name the document that causes the receipt.
	SourceType string
	SourceID   uuid.UUID
	// Description is the Indonesian text of the journal.
	Description string
	// CreditAccount is the other side of the journal, for a goods receipt
	// finance.AccountsPayable.
	CreditAccount finance.SystemKey
	// WarehouseID is where the stock goes; zero means the default warehouse.
	WarehouseID uuid.UUID
	Lines       []domain.ReceiptLine
}

// Received is what a receipt wrote.
type Received struct {
	// BatchIDs has the new batch of each line, in the order of the lines.
	BatchIDs []uuid.UUID
	// Journal is nil when the receipt is worth nothing, for example bonus goods.
	Journal *finance.PostedJournal
}

// Receive adds one batch and one movement per line to the company's default
// warehouse and posts one journal (Persediaan against CreditAccount), all inside
// the caller's transaction. createdBy is nil for a system action. After an error
// the caller rolls the transaction back.
func Receive(ctx context.Context, tx pgx.Tx, receipt Receipt, createdBy *uuid.UUID) (Received, error) {
	queries := store.New(tx)
	if err := validateReceipt(ctx, queries, receipt); err != nil {
		return Received{}, err
	}
	var warehouseID uuid.UUID
	var err error
	if receipt.WarehouseID == uuid.Nil {
		warehouseID, err = queries.DefaultWarehouseID(ctx, receipt.CompanyID)
	} else {
		warehouseID, err = queries.ActiveWarehouseID(ctx, receipt.CompanyID, receipt.WarehouseID)
	}
	if err != nil {
		return Received{}, fmt.Errorf("inventory: receive: %w", err)
	}

	received := Received{BatchIDs: make([]uuid.UUID, len(receipt.Lines))}
	total := decimal.Zero
	for i, line := range receipt.Lines {
		batchID, err := ids.New()
		if err != nil {
			return Received{}, fmt.Errorf("inventory: receive: %w", err)
		}
		movementID, err := ids.New()
		if err != nil {
			return Received{}, fmt.Errorf("inventory: receive: %w", err)
		}
		var batchNumber *string
		if line.BatchNumber != "" {
			batchNumber = &line.BatchNumber
		}
		unitCost := domain.UnitCost(line)
		if err := queries.InsertBatch(ctx, gen.InsertBatchParams{
			ID: batchID, CompanyID: receipt.CompanyID, ProductID: line.ProductID,
			BatchNumber: batchNumber, ExpiryDate: line.ExpiryDate,
			BatchUnitCost: unitCost, CreatedBy: createdBy,
		}); err != nil {
			return Received{}, fmt.Errorf("inventory: insert batch: %w", err)
		}
		if err := queries.InsertMovement(ctx, gen.InsertMovementParams{
			ID: movementID, CompanyID: receipt.CompanyID, WarehouseID: warehouseID,
			ProductID: line.ProductID, BatchID: batchID,
			Quantity: line.Quantity.Decimal, BatchUnitCost: unitCost, ValueAmount: line.TotalValue.Decimal,
			Reason: reasonReceipt, MovementDate: receipt.Date,
			SourceType: receipt.SourceType, SourceID: receipt.SourceID, CreatedBy: createdBy,
		}); err != nil {
			return Received{}, fmt.Errorf("inventory: insert movement: %w", err)
		}
		received.BatchIDs[i] = batchID
		total = total.Add(line.TotalValue.Decimal)
	}

	// Posted last: other postings of the month wait for it.
	if total.IsZero() {
		return received, nil
	}
	amount := money.Money{Decimal: total}
	journal, err := finance.PostJournal(ctx, tx, finance.JournalEntry{
		CompanyID: receipt.CompanyID, EntryDate: receipt.Date, Description: receipt.Description,
		SourceType: receipt.SourceType, SourceID: &receipt.SourceID,
		Lines: []finance.JournalLine{
			{Account: finance.Inventory, Debit: amount},
			{Account: receipt.CreditAccount, Credit: amount},
		},
	}, createdBy)
	if err != nil {
		return Received{}, fmt.Errorf("inventory: post receipt journal: %w", err)
	}
	received.Journal = &journal
	return received, nil
}

// validateReceipt checks everything before anything is written.
func validateReceipt(ctx context.Context, queries *store.Queries, receipt Receipt) error {
	if receipt.CompanyID == uuid.Nil {
		return domain.ErrValidation("companyId", "is required")
	}
	if receipt.Date.IsZero() {
		return domain.ErrValidation("date", "is required")
	}
	if err := domain.ValidateSource(receipt.SourceType, receipt.SourceID); err != nil {
		return err
	}
	if receipt.CreditAccount == finance.Inventory {
		return domain.ErrValidation("creditAccount", "must not be the inventory account")
	}
	if len(receipt.Lines) == 0 {
		return domain.ErrValidation("lines", "at least one line is required")
	}
	productIDs := make([]uuid.UUID, len(receipt.Lines))
	for i, line := range receipt.Lines {
		productIDs[i] = line.ProductID
	}
	tracks, err := queries.Products(ctx, productIDs)
	if err != nil {
		return fmt.Errorf("inventory: receive: %w", err)
	}
	for i, line := range receipt.Lines {
		if err := domain.ValidateReceiptLine(i, line, tracks[line.ProductID], receipt.Date); err != nil {
			return err
		}
	}
	return nil
}
