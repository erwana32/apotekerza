// Package inventory is the public interface of the inventory module. Other
// modules import only this package; it is their way in (ADR-0001).
package inventory

import (
	"context"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/erwana32/apotekerza/internal/inventory/app"
	"github.com/erwana32/apotekerza/internal/inventory/domain"
	"github.com/erwana32/apotekerza/internal/platform/money"
)

// The types below are aliases: callers use inventory.Receipt without importing
// this module's domain/ or app/ packages.
type (
	Receipt     = app.Receipt
	ReceiptLine = domain.ReceiptLine
	Received    = app.Received
	Issue       = app.Issue
	IssueLine   = app.IssueLine
	Issued      = app.Issued
	Allocation  = domain.Allocation
	Reversal    = app.Reversal
	Reversed    = app.Reversed
)

var (
	// ErrStockAlreadyUsed matches STOCK_ALREADY_USED with errors.Is.
	ErrStockAlreadyUsed = domain.ErrStockAlreadyUsed
	// ErrInsufficientStock matches INSUFFICIENT_STOCK with errors.Is.
	ErrInsufficientStock = domain.ErrInsufficientStock
	// ErrBatchRequired matches BATCH_REQUIRED with errors.Is.
	ErrBatchRequired = domain.ErrBatchRequired
	// ErrExpiryRequired matches EXPIRY_REQUIRED with errors.Is.
	ErrExpiryRequired = domain.ErrExpiryRequired
	// ErrBatchExpired matches BATCH_EXPIRED with errors.Is.
	ErrBatchExpired = domain.ErrBatchExpired
	// ErrProductNotFound matches PRODUCT_NOT_FOUND with errors.Is.
	ErrProductNotFound = domain.ErrProductNotFound
	// ErrWarehouseNotFound matches WAREHOUSE_NOT_FOUND with errors.Is.
	ErrWarehouseNotFound = domain.ErrWarehouseNotFound
)

// Receive adds stock as new batches and posts its journal, inside the caller's
// transaction. Post as late in the transaction as possible: other journals of
// the month wait for it. createdBy is the user of the request, or nil for a
// system action. After an error the caller rolls the transaction back.
func Receive(ctx context.Context, tx pgx.Tx, receipt Receipt, createdBy *uuid.UUID) (Received, error) {
	return app.Receive(ctx, tx, receipt, createdBy)
}

// ReserveAndIssue takes stock out, first expired first out, and posts the cost
// of goods sold, inside the caller's transaction. Pass all the lines of a
// document in one call. The transaction must be READ COMMITTED (the default).
// Post as late in it as possible. After an error the caller rolls it back.
func ReserveAndIssue(ctx context.Context, tx pgx.Tx, issue Issue, createdBy *uuid.UUID) (Issued, error) {
	return app.ReserveAndIssue(ctx, tx, issue, createdBy)
}

// ReverseReceipt takes the stock of a document's receipt out again with
// reversing movements and reverses its journal, inside the caller's
// transaction. It is refused when any of that stock has moved since. The
// transaction must be READ COMMITTED (the default). Post as late in it as
// possible. After an error the caller rolls it back.
func ReverseReceipt(ctx context.Context, tx pgx.Tx, reversal Reversal, createdBy *uuid.UUID) (Reversed, error) {
	return app.ReverseReceipt(ctx, tx, reversal, createdBy)
}

// Available returns how much of each product can be sold on date (Asia/Jakarta)
// from the default warehouse, in the smallest unit. It locks nothing, so the
// figure may be out of date by the time of a sale: ReserveAndIssue decides.
func Available(ctx context.Context, tx pgx.Tx, companyID uuid.UUID, date time.Time, productIDs []uuid.UUID) (map[uuid.UUID]money.Quantity, error) {
	return app.Available(ctx, tx, companyID, date, productIDs)
}
