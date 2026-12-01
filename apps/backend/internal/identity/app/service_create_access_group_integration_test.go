//go:build integration

package app_test

import (
	"context"
	"encoding/json"
	"slices"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/erwana32/apotekerza/internal/identity/app"
	"github.com/erwana32/apotekerza/internal/identity/domain"
)

// auditChange is one field of an audit changes document. from and to stay raw
// so a test can decide how to decode them (a list of permissions or of ids).
type auditChange struct {
	From json.RawMessage `json:"from"`
	To   json.RawMessage `json:"to"`
}

// auditRow is the newest audit event of one record, read back as stored.
type auditRow struct {
	Action     string
	ActorID    *uuid.UUID
	CompanyID  uuid.UUID
	RawChanges string
	Changes    map[string]auditChange
}

// latestAuditRow reads the newest audit event for a record directly from the
// append-only table, so the test sees exactly what a history screen would read.
func latestAuditRow(t *testing.T, pool *pgxpool.Pool, entity string, entityID uuid.UUID) auditRow {
	t.Helper()

	var raw []byte
	var row auditRow
	if err := pool.QueryRow(context.Background(),
		`SELECT action, actor_user_id, company_id, changes
		   FROM identity_audit_log
		  WHERE entity = $1 AND entity_id = $2
		  ORDER BY id DESC LIMIT 1`, entity, entityID).
		Scan(&row.Action, &row.ActorID, &row.CompanyID, &raw); err != nil {
		t.Fatalf("read audit row for %s %s: %v", entity, entityID, err)
	}
	row.RawChanges = string(raw)
	if err := json.Unmarshal(raw, &row.Changes); err != nil {
		t.Fatalf("decode audit changes %s: %v", raw, err)
	}
	return row
}

// decodeStringList decodes a changes side into a string list. A JSON null and
// an empty list both decode to an empty list.
func decodeStringList(t *testing.T, raw json.RawMessage) []string {
	t.Helper()

	var values []string
	if err := json.Unmarshal(raw, &values); err != nil {
		t.Fatalf("decode list %s: %v", raw, err)
	}
	return values
}

func TestUpdateAccessGroup_RecordsPermissionChangesInAudit(t *testing.T) {
	ctx := context.Background()
	service, pool := newService(t)

	groupID := newGroup(t, service, "Kasir", "identity.user.read")
	// The actor must be a stored user (the audit row has a foreign key).
	actorUser := newUser(t, service, "audit.aktor", nil)
	actor := app.SessionContext{UserID: actorUser.ID, CompanyID: actorUser.CompanyID}

	// The request order is deliberately not sorted: the audit stores sorted sets.
	next := []string{"identity.group.read", "identity.user.read"}
	if _, err := service.UpdateAccessGroup(ctx, &actor, app.UpdateAccessGroupInput{
		ID:          groupID,
		Name:        "Kasir",
		IsActive:    true,
		Permissions: &next,
	}); err != nil {
		t.Fatalf("update permissions: %v", err)
	}

	row := latestAuditRow(t, pool, domain.EntityAccessGroup, groupID)
	if row.Action != domain.ActionUpdate {
		t.Fatalf("action = %q, want %q", row.Action, domain.ActionUpdate)
	}
	if row.ActorID == nil || *row.ActorID != actor.UserID {
		t.Fatalf("actor = %v, want %s", row.ActorID, actor.UserID)
	}
	if row.CompanyID != actor.CompanyID {
		t.Fatalf("company = %s, want the actor's company %s", row.CompanyID, actor.CompanyID)
	}

	change, ok := row.Changes["permissions"]
	if !ok {
		t.Fatalf("changes = %s, want a permissions key", row.RawChanges)
	}
	if got := decodeStringList(t, change.From); !slices.Equal(got, []string{"identity.user.read"}) {
		t.Fatalf("permissions.from = %v, want the stored set", got)
	}
	if got := decodeStringList(t, change.To); !slices.Equal(got, []string{"identity.group.read", "identity.user.read"}) {
		t.Fatalf("permissions.to = %v, want the sorted replacement set", got)
	}
}

func TestUpdateAccessGroup_UnchangedPermissionsRecordNoAuditKey(t *testing.T) {
	ctx := context.Background()
	service, pool := newService(t)

	groupID := newGroup(t, service, "Gudang", "identity.user.read", "identity.group.read")

	// Same set as stored, in another order: no permissions change.
	same := []string{"identity.group.read", "identity.user.read"}
	if _, err := service.UpdateAccessGroup(ctx, nil, app.UpdateAccessGroupInput{
		ID:          groupID,
		Name:        "Gudang",
		IsActive:    true,
		Permissions: &same,
	}); err != nil {
		t.Fatalf("re-send the same permissions: %v", err)
	}

	row := latestAuditRow(t, pool, domain.EntityAccessGroup, groupID)
	if _, ok := row.Changes["permissions"]; ok {
		t.Fatalf("changes = %s, an identical set must record no permissions key", row.RawChanges)
	}
	// An update with no effective change still writes one event (existing
	// behaviour): the row exists with an empty changes document.
	if len(row.Changes) != 0 {
		t.Fatalf("changes = %s, want an empty document", row.RawChanges)
	}
}

func TestCreateAccessGroup_RecordsSessionActorOnRowAndAudit(t *testing.T) {
	ctx := context.Background()
	service, pool := newService(t)
	actor := newActorUser(t, service, "audit.grup", "Uji Grup")
	session := app.SessionContext{
		UserID: actor.ID, CompanyID: actor.CompanyID, DisplayName: actor.DisplayName,
	}

	created, err := service.CreateAccessGroup(ctx, &session, app.CreateAccessGroupInput{
		Name:        "Grup Uji",
		Permissions: []string{"identity.user.read"},
	})
	if err != nil {
		t.Fatalf("create access group: %v", err)
	}
	if created.CreatedBy == nil || created.CreatedBy.ID != session.UserID ||
		created.CreatedBy.DisplayName != session.DisplayName {
		t.Fatalf("createdBy on result = %+v, want %+v", created.CreatedBy, session)
	}
	if created.UpdatedBy == nil || created.UpdatedBy.ID != session.UserID {
		t.Fatalf("updatedBy on result = %+v, want the creator", created.UpdatedBy)
	}

	createdBy, updatedBy, createdName, updatedName := groupRowActors(t, pool, created.ID)
	if createdBy != session.UserID.String() || updatedBy != session.UserID.String() ||
		createdName != session.DisplayName || updatedName != session.DisplayName {
		t.Fatalf("stored actors = %s/%s (%q/%q), want %s", createdBy, updatedBy,
			createdName, updatedName, session.UserID)
	}

	row := latestAuditRow(t, pool, domain.EntityAccessGroup, created.ID)
	if row.Action != domain.ActionCreate || row.ActorID == nil || *row.ActorID != session.UserID {
		t.Fatalf("audit row = %+v, want create by %s", row, session.UserID)
	}
	if createdBy != row.ActorID.String() || updatedBy != row.ActorID.String() {
		t.Fatalf("actor columns %s/%s do not match audit actor %s", createdBy, updatedBy, row.ActorID)
	}
}
