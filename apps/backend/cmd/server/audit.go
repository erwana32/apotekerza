package main

import (
	"context"

	"github.com/jackc/pgx/v5"

	"github.com/erwana32/apotekerza/internal/identity"
	"github.com/erwana32/apotekerza/internal/masterdata/app"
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
