// Package domain holds the inventory entities and the rules that need no
// database and no HTTP.
package domain

import (
	"fmt"
	"net/http"

	"github.com/google/uuid"
)

// Error is a domain error carrying the stable API code, its HTTP status, and
// optional machine-readable detail.
type Error struct {
	code string
	// Status is the HTTP status a handler returns.
	Status int
	// Developer is the English message for developers; never user-facing text.
	Developer string
	detail    map[string]any
}

func (e *Error) Error() string { return fmt.Sprintf("%s: %s", e.code, e.Developer) }

// Is matches by code, so errors.Is works on a copy that carries detail.
func (e *Error) Is(target error) bool {
	other, ok := target.(*Error)
	return ok && other.code == e.code
}

// Code satisfies platform/apierror.APIError.
func (e *Error) Code() string { return e.code }

// StatusCode satisfies platform/apierror.APIError.
func (e *Error) StatusCode() int { return e.Status }

// DeveloperMessage satisfies platform/apierror.APIError.
func (e *Error) DeveloperMessage() string { return e.Developer }

// Detail returns the machine-readable detail, or nil.
func (e *Error) Detail() map[string]any { return e.detail }

func newError(code string, status int, developer string) *Error {
	return &Error{code: code, Status: status, Developer: developer}
}

// ErrValidation returns a validation failure for one field.
func ErrValidation(field, reason string) *Error {
	e := newError("VALIDATION_FAILED", http.StatusUnprocessableEntity, "validation failed")
	e.detail = map[string]any{"field": field, "reason": reason}
	return e
}

// ErrInsufficientStock is returned when the sellable batches hold less than the
// quantity asked for. Expired stock is not sellable.
var ErrInsufficientStock = newError("INSUFFICIENT_STOCK", http.StatusConflict, "not enough sellable stock")

// InsufficientStock is ErrInsufficientStock naming the product that is short.
func InsufficientStock(productID uuid.UUID) *Error {
	return ErrInsufficientStock.withDetail("productId", productID.String())
}

// ErrStockAlreadyUsed is returned when stock of a receipt that is to be reversed
// has moved since.
var ErrStockAlreadyUsed = newError("STOCK_ALREADY_USED", http.StatusConflict, "stock of the receipt has been used")

// StockAlreadyUsed is ErrStockAlreadyUsed naming a product whose stock moved.
func StockAlreadyUsed(productID uuid.UUID) *Error {
	return ErrStockAlreadyUsed.withDetail("productId", productID.String())
}

// ErrBatchRequired is returned when a batch-tracked product is received without
// a batch number.
var ErrBatchRequired = newError("BATCH_REQUIRED", http.StatusUnprocessableEntity, "batch number is required")

// ErrExpiryRequired is returned when a batch-tracked product is received without
// an expiry date.
var ErrExpiryRequired = newError("EXPIRY_REQUIRED", http.StatusUnprocessableEntity, "expiry date is required")

// ErrBatchExpired is returned when an expired batch is received.
var ErrBatchExpired = newError("BATCH_EXPIRED", http.StatusUnprocessableEntity, "the batch is expired")

// ErrProductNotFound is returned when a line names a product that does not
// exist. The code is the one masterdata uses.
var ErrProductNotFound = newError("PRODUCT_NOT_FOUND", http.StatusNotFound, "product not found")

// ErrWarehouseNotFound is returned when the company has no default warehouse.
var ErrWarehouseNotFound = newError("WAREHOUSE_NOT_FOUND", http.StatusNotFound, "warehouse not found")

// withDetail returns a copy carrying one detail, so the shared values are never
// changed.
func (e *Error) withDetail(key string, value any) *Error {
	c := *e
	c.detail = map[string]any{key: value}
	return &c
}
