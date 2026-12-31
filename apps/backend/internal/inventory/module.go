// Package inventory is the public interface of the inventory module. Other
// modules import only this package; it is their way in (ADR-0001).
package inventory

import (
	"context"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/erwana32/apotekerza/internal/inventory/app"
	"github.com/erwana32/apotekerza/internal/inventory/domain"
)

// The types below are aliases: callers use inventory.Receipt without importing
// this module's domain/ or app/ packages.
type (
	Receipt     = app.Receipt
	ReceiptLine = domain.ReceiptLine
	Received    = app.Received
)

var (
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
