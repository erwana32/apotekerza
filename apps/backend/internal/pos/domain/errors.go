// Package domain holds the pos entities and the rules that need no database and
// no HTTP.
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

// ErrPrescriptionRequired is returned for a prescription or controlled drug,
// which cannot be sold until prescriptions exist.
var ErrPrescriptionRequired = newError("PRESCRIPTION_REQUIRED", http.StatusUnprocessableEntity,
	"the product needs a prescription")

// ErrProductNotSold is returned for a product switched off for selling.
var ErrProductNotSold = newError("PRODUCT_NOT_SOLD", http.StatusUnprocessableEntity, "the product is not sold")

// ErrPriceChanged is returned when the total is not the one the cashier saw.
var ErrPriceChanged = newError("PRICE_CHANGED", http.StatusConflict, "the total has changed")

// ErrProductNotFound is returned when a line names a product that does not
// exist. The code is the one masterdata uses.
var ErrProductNotFound = newError("PRODUCT_NOT_FOUND", http.StatusNotFound, "product not found")

// ErrSaleNotFound is returned when the company has no such sale.
var ErrSaleNotFound = newError("SALE_NOT_FOUND", http.StatusNotFound, "sale not found")

// WithDetail returns a copy carrying one detail, so the shared values are never
// changed.
func (e *Error) WithDetail(key string, value any) *Error {
	c := *e
	c.detail = map[string]any{key: value}
	return &c
}

// ErrPaymentInsufficient is returned when the money received is less than the
// total of the sale.
var ErrPaymentInsufficient = newError("PAYMENT_INSUFFICIENT", http.StatusUnprocessableEntity,
	"the money received does not cover the total")
