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

// ErrPaymentInsufficient is returned when the money received is less than the
// total of the sale.
var ErrPaymentInsufficient = newError("PAYMENT_INSUFFICIENT", http.StatusUnprocessableEntity,
	"the money received does not cover the total")
