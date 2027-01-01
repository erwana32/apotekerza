// Package domain holds the purchase entities and the rules that need no database
// and no HTTP.
package domain

import (
	"fmt"
	"net/http"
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

// ErrSupplierRequired is returned when a receipt has no usable supplier: none
// given, unknown, not marked as a supplier, or inactive.
var ErrSupplierRequired = newError("SUPPLIER_REQUIRED", http.StatusUnprocessableEntity,
	"an active supplier is required")

// ErrProductNotFound is returned when a line names a product that does not
// exist. The code is the one masterdata uses.
var ErrProductNotFound = newError("PRODUCT_NOT_FOUND", http.StatusNotFound, "product not found")

// ErrGoodsReceiptNotFound is returned when the company has no such receipt.
var ErrGoodsReceiptNotFound = newError("GOODS_RECEIPT_NOT_FOUND", http.StatusNotFound, "goods receipt not found")

// ErrGoodsReceiptAlreadyCancelled is returned when a receipt is cancelled a
// second time.
var ErrGoodsReceiptAlreadyCancelled = newError("GOODS_RECEIPT_ALREADY_CANCELLED", http.StatusConflict,
	"the goods receipt is cancelled already")

// ErrBatchExpired is returned when a line's batch has expired by today. The
// code is the one inventory uses.
var ErrBatchExpired = newError("BATCH_EXPIRED", http.StatusUnprocessableEntity, "the batch has expired")

// withDetail returns a copy carrying one detail, so the shared values are never
// changed.
func (e *Error) withDetail(key string, value any) *Error {
	c := *e
	c.detail = map[string]any{key: value}
	return &c
}
