// Package app holds the purchase use cases. One use case per service_*.go file;
// each owns its transaction boundary.
package app

import (
	"context"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/erwana32/apotekerza/internal/platform/clock"
)

// Service holds the dependencies every purchase use case shares.
type Service struct {
	pool  *pgxpool.Pool
	audit AuditRecorder
	clock clock.Clock
}

// NewService builds the purchase service.
func NewService(pool *pgxpool.Pool, audit AuditRecorder, clk clock.Clock) *Service {
	return &Service{pool: pool, audit: audit, clock: clk}
}

// Actor is who performs a change, and for which company.
type Actor struct {
	UserID    uuid.UUID
	CompanyID uuid.UUID
}

// userID returns the actor's id, or nil for a system action.
func (a Actor) userID() *uuid.UUID {
	if a.UserID == uuid.Nil {
		return nil
	}
	return &a.UserID
}

// AuditEvent is one audit entry handed to the identity module.
type AuditEvent struct {
	CompanyID   uuid.UUID
	ActorUserID *uuid.UUID
	Action      string
	Entity      string
	EntityID    *uuid.UUID
	Changes     map[string]any
}

// AuditRecorder writes an audit entry in the caller's transaction. The
// composition root implements it with identity, which purchase does not import.
type AuditRecorder interface {
	RecordAuditTx(ctx context.Context, tx pgx.Tx, event AuditEvent) error
}
