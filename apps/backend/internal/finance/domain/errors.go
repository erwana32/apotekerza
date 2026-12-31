// Package domain holds the finance entities and the rules that need no
// database and no HTTP.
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

// ErrJournalUnbalanced is returned when a journal has fewer than two lines or
// its total debit differs from its total credit.
var ErrJournalUnbalanced = newError("JOURNAL_UNBALANCED", http.StatusUnprocessableEntity, "journal debit and credit must be equal")

// ErrAccountNotFound is returned when a line names an account that does not
// exist.
var ErrAccountNotFound = newError("ACCOUNT_NOT_FOUND", http.StatusNotFound, "account not found")

// ErrJournalNotFound is returned when the company has no such journal.
var ErrJournalNotFound = newError("JOURNAL_NOT_FOUND", http.StatusNotFound, "journal not found")

// ErrJournalAlreadyReversed is returned when a journal was reversed before.
var ErrJournalAlreadyReversed = newError("JOURNAL_ALREADY_REVERSED", http.StatusConflict, "journal is already reversed")

// ErrJournalNotReversible is returned when the journal is itself a reversal.
var ErrJournalNotReversible = newError("JOURNAL_NOT_REVERSIBLE", http.StatusUnprocessableEntity, "a reversing journal cannot be reversed")
