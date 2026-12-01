// Package app holds the masterdata use cases. One use case per service_*.go
// file; each owns its transaction boundary and calls the store layer.
package app

import (
	"context"
	"errors"
	"fmt"
	"reflect"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/shopspring/decimal"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
)

// Service holds the dependencies every masterdata use case shares.
// Handlers build one Service at startup; each use case opens its own
// transaction, so a product and its audit entry commit together.
type Service struct {
	pool  *pgxpool.Pool
	audit AuditRecorder
}

// Actor is who performs a change. The company scopes the audit entry; a system
// action has no user. DisplayName is what the response shows as "Dibuat oleh" /
// "Diubah oleh"; a read gets it from the join instead.
type Actor struct {
	UserID      uuid.UUID
	CompanyID   uuid.UUID
	DisplayName string
}

// userID returns the actor's id, or nil for a system action, so the audit
// column stays NULL rather than pointing at no row.
func (a Actor) userID() *uuid.UUID {
	if a.UserID == uuid.Nil {
		return nil
	}
	return &a.UserID
}

// ref returns the actor as the row's "who touched it" reference, or nil for a
// system action (the columns stay NULL).
func (a Actor) ref() *domain.UserRef {
	if a.UserID == uuid.Nil {
		return nil
	}
	return &domain.UserRef{ID: a.UserID, DisplayName: a.DisplayName}
}

// AuditEvent is one audit entry handed to the identity module. Changes carries
// field references only (old and new values), never sensitive data (hard rule
// 10). The event is written in the caller's transaction, so a failed masterdata
// change leaves no audit row behind.
type AuditEvent struct {
	CompanyID   uuid.UUID
	ActorUserID *uuid.UUID
	Action      string
	Entity      string
	EntityID    *uuid.UUID
	Changes     map[string]any
}

// AuditRecorder is the part of the identity module masterdata needs. Identity's
// module.go implements it; masterdata depends on this small interface so it
// never imports identity's internals (ADR-0001).
type AuditRecorder interface {
	RecordAuditTx(ctx context.Context, tx pgx.Tx, event AuditEvent) error
}

// NewService builds the masterdata service.
func NewService(pool *pgxpool.Pool, audit AuditRecorder) *Service {
	return &Service{pool: pool, audit: audit}
}

// recordAudit appends one audit event inside tx.
func (s *Service) recordAudit(ctx context.Context, tx pgx.Tx, event AuditEvent) error {
	if s.audit == nil {
		return fmt.Errorf("masterdata: record audit: no recorder configured")
	}
	if err := s.audit.RecordAuditTx(ctx, tx, event); err != nil {
		return fmt.Errorf("masterdata: record audit: %w", err)
	}
	return nil
}

// asDomainError keeps an existing domain error and wraps anything else as an
// internal error, so a handler never leaks a raw database message.
func asDomainError(err error) error {
	var domainErr *domain.Error
	if errors.As(err, &domainErr) {
		return domainErr
	}
	return fmt.Errorf("%w: %w", domain.ErrInternal, err)
}

// optionalText trims an optional text field and stores an empty value as NULL,
// so "no value" has one representation in the database.
func optionalText(value *string) *string {
	if value == nil {
		return nil
	}
	trimmed := strings.TrimSpace(*value)
	if trimmed == "" {
		return nil
	}
	return &trimmed
}

// change records a field in an audit diff only when the value moved. A field
// that did not change is not history and is left out, so the trail stays small.
func change(changes map[string]any, field string, from, to any) {
	if reflect.DeepEqual(from, to) {
		return
	}
	changes[field] = map[string]any{"from": from, "to": to}
}

// diffOptional records an optional value that compares with ==. The pointers are
// dereferenced first, so an equal value behind a new pointer is not a change.
func diffOptional[T comparable](changes map[string]any, field string, from, to *T) {
	change(changes, field, valueOrNil(from), valueOrNil(to))
}

// valueOrNil dereferences value for an audit entry, keeping NULL visible.
func valueOrNil[T any](value *T) any {
	if value == nil {
		return nil
	}
	return *value
}

// diffDecimal records an exact decimal change at the given scale (2 for money,
// 4 for quantities). Decimals are compared by value, never as text, so 500.00
// and 500 are the same amount.
func diffDecimal(changes map[string]any, field string, from, to *decimal.Decimal, scale int32) {
	switch {
	case from == nil && to == nil:
		return
	case from == nil || to == nil:
		changes[field] = map[string]any{"from": decimalText(from, scale), "to": decimalText(to, scale)}
	case !from.Equal(*to):
		changes[field] = map[string]any{"from": from.StringFixed(scale), "to": to.StringFixed(scale)}
	}
}

// decimalText renders an optional decimal for the audit log, keeping NULL.
func decimalText(value *decimal.Decimal, scale int32) any {
	if value == nil {
		return nil
	}
	return value.StringFixed(scale)
}
