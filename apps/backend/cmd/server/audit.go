package main

import (
	"context"

	"github.com/jackc/pgx/v5"

	"github.com/erwana32/apotekerza/internal/identity"
	"github.com/erwana32/apotekerza/internal/masterdata/app"
	"github.com/erwana32/apotekerza/internal/pos"
	"github.com/erwana32/apotekerza/internal/purchase"
)

// masterdataAudit adapts masterdata's small AuditRecorder interface to the
// identity module's RecordAuditTx. Both event structs carry the same fields;
// the conversion is explicit so neither module imports the other's internals
// (ADR-0001). The adapter lives at the composition root, where both modules
// are already known.
type masterdataAudit struct {
	identity *identity.Module
}

func (a masterdataAudit) RecordAuditTx(ctx context.Context, tx pgx.Tx, event app.AuditEvent) error {
	return a.identity.RecordAuditTx(ctx, tx, identity.AuditEvent{
		CompanyID:   event.CompanyID,
		ActorUserID: event.ActorUserID,
		Action:      event.Action,
		Entity:      event.Entity,
		EntityID:    event.EntityID,
		Changes:     event.Changes,
	})
}

// purchaseAudit is the same adapter for purchase.
type purchaseAudit struct {
	identity *identity.Module
}

func (a purchaseAudit) RecordAuditTx(ctx context.Context, tx pgx.Tx, event purchase.AuditEvent) error {
	return a.identity.RecordAuditTx(ctx, tx, identity.AuditEvent{
		CompanyID:   event.CompanyID,
		ActorUserID: event.ActorUserID,
		Action:      event.Action,
		Entity:      event.Entity,
		EntityID:    event.EntityID,
		Changes:     event.Changes,
	})
}

// purchaseActor reads the user the identity guard put on the request. Without
// one it fails closed.
func purchaseActor(ctx context.Context) (purchase.Actor, error) {
	session, ok := identity.SessionFromContext(ctx)
	if !ok {
		return purchase.Actor{}, identity.ErrSessionExpired
	}
	return purchase.Actor{UserID: session.UserID, CompanyID: session.CompanyID}, nil
}

// posAudit is the same adapter for pos.
type posAudit struct {
	identity *identity.Module
}

func (a posAudit) RecordAuditTx(ctx context.Context, tx pgx.Tx, event pos.AuditEvent) error {
	return a.identity.RecordAuditTx(ctx, tx, identity.AuditEvent{
		CompanyID:   event.CompanyID,
		ActorUserID: event.ActorUserID,
		Action:      event.Action,
		Entity:      event.Entity,
		EntityID:    event.EntityID,
		Changes:     event.Changes,
	})
}
