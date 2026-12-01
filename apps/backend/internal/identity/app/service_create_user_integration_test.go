//go:build integration

package app_test

import (
	"context"
	"encoding/json"
	"slices"
	"sort"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/identity/app"
	"github.com/erwana32/apotekerza/internal/identity/domain"
	"github.com/erwana32/apotekerza/internal/platform/ids"
)

// sortedIDs returns the ids in the order the store returns them
// (ORDER BY access_group_id), for comparing audit from/to lists.
func sortedIDs(ids ...uuid.UUID) []uuid.UUID {
	sorted := append([]uuid.UUID(nil), ids...)
	sort.Slice(sorted, func(i, j int) bool { return sorted[i].String() < sorted[j].String() })
	return sorted
}

// decodeIDList decodes one changes side into UUIDs, failing on a non-id value.
func decodeIDList(t *testing.T, raw json.RawMessage) []uuid.UUID {
	t.Helper()

	values := decodeStringList(t, raw)
	ids := make([]uuid.UUID, 0, len(values))
	for _, value := range values {
		id, err := uuid.Parse(value)
		if err != nil {
			t.Fatalf("decode id %q: %v", value, err)
		}
		ids = append(ids, id)
	}
	return ids
}

func TestUpdateUser_RecordsGroupMembershipChangesInAudit(t *testing.T) {
	ctx := context.Background()
	service, pool := newService(t)

	companyID := ids.DefaultCompanyID
	user, err := service.CreateUser(ctx, nil, app.CreateUserInput{
		CompanyID:   companyID,
		Username:    "anggota.uji",
		DisplayName: "Anggota Uji",
		Password:    testPassword,
	})
	if err != nil {
		t.Fatalf("create user: %v", err)
	}

	first := newGroup(t, service, "Kasir", "identity.user.read")
	second := newGroup(t, service, "Gudang", "identity.group.read")
	wantBoth := sortedIDs(first, second)
	// The actor must be a stored user (the audit row has a foreign key).
	actorUser := newUser(t, service, "audit.aktor", nil)
	actor := app.SessionContext{UserID: actorUser.ID, CompanyID: actorUser.CompanyID}

	// Add the first group.
	addFirst := []uuid.UUID{first}
	if _, err := service.UpdateUser(ctx, &actor, app.UpdateUserInput{
		ID: user.ID, DisplayName: user.DisplayName, IsActive: true, GroupIDs: &addFirst,
	}); err != nil {
		t.Fatalf("add first group: %v", err)
	}

	row := latestAuditRow(t, pool, domain.EntityUser, user.ID)
	if row.Action != domain.ActionUpdate {
		t.Fatalf("action = %q, want %q", row.Action, domain.ActionUpdate)
	}
	if row.ActorID == nil || *row.ActorID != actor.UserID {
		t.Fatalf("actor = %v, want %s", row.ActorID, actor.UserID)
	}
	// A user event belongs to the user's company, as before.
	if row.CompanyID != companyID {
		t.Fatalf("company = %s, want the user's company %s", row.CompanyID, companyID)
	}
	change, ok := row.Changes["groupIds"]
	if !ok {
		t.Fatalf("changes = %s, want a groupIds key", row.RawChanges)
	}
	if got := decodeIDList(t, change.From); len(got) != 0 {
		t.Fatalf("groupIds.from = %v, want an empty list", got)
	}
	if got := decodeIDList(t, change.To); !slices.Equal(got, []uuid.UUID{first}) {
		t.Fatalf("groupIds.to = %v, want [%s]", got, first)
	}
	if strings.Contains(row.RawChanges, testPassword) || strings.Contains(row.RawChanges, "$argon2id") {
		t.Fatalf("changes = %s, must not contain a password or hash", row.RawChanges)
	}

	// Send both groups, unsorted; membership is replaced, and the stored lists
	// stay sorted.
	addSecond := []uuid.UUID{second, first}
	if _, err := service.UpdateUser(ctx, &actor, app.UpdateUserInput{
		ID: user.ID, DisplayName: user.DisplayName, IsActive: true, GroupIDs: &addSecond,
	}); err != nil {
		t.Fatalf("add second group: %v", err)
	}

	row = latestAuditRow(t, pool, domain.EntityUser, user.ID)
	change, ok = row.Changes["groupIds"]
	if !ok {
		t.Fatalf("changes = %s, want a groupIds key", row.RawChanges)
	}
	if got := decodeIDList(t, change.From); !slices.Equal(got, []uuid.UUID{first}) {
		t.Fatalf("groupIds.from = %v, want [%s]", got, first)
	}
	if got := decodeIDList(t, change.To); !slices.Equal(got, wantBoth) {
		t.Fatalf("groupIds.to = %v, want %v", got, wantBoth)
	}

	// Remove every group.
	remove := []uuid.UUID{}
	if _, err := service.UpdateUser(ctx, &actor, app.UpdateUserInput{
		ID: user.ID, DisplayName: user.DisplayName, IsActive: true, GroupIDs: &remove,
	}); err != nil {
		t.Fatalf("remove groups: %v", err)
	}

	row = latestAuditRow(t, pool, domain.EntityUser, user.ID)
	change, ok = row.Changes["groupIds"]
	if !ok {
		t.Fatalf("changes = %s, want a groupIds key", row.RawChanges)
	}
	if got := decodeIDList(t, change.From); !slices.Equal(got, wantBoth) {
		t.Fatalf("groupIds.from = %v, want %v", got, wantBoth)
	}
	if got := decodeIDList(t, change.To); len(got) != 0 {
		t.Fatalf("groupIds.to = %v, want an empty list", got)
	}
}

func TestUpdateUser_UnchangedAndOmittedGroupsRecordNoAuditKey(t *testing.T) {
	ctx := context.Background()
	service, pool := newService(t)

	first := newGroup(t, service, "Kasir", "identity.user.read")
	second := newGroup(t, service, "Gudang", "identity.group.read")

	companyID := ids.DefaultCompanyID
	user, err := service.CreateUser(ctx, nil, app.CreateUserInput{
		CompanyID:   companyID,
		Username:    "anggota.tetap",
		DisplayName: "Anggota Tetap",
		Password:    testPassword,
		GroupIDs:    []uuid.UUID{first, second},
	})
	if err != nil {
		t.Fatalf("create user: %v", err)
	}

	// Same set, different order: no membership change.
	reordered := []uuid.UUID{second, first}
	if _, err := service.UpdateUser(ctx, nil, app.UpdateUserInput{
		ID: user.ID, DisplayName: user.DisplayName, IsActive: true, GroupIDs: &reordered,
	}); err != nil {
		t.Fatalf("re-send the same groups: %v", err)
	}

	row := latestAuditRow(t, pool, domain.EntityUser, user.ID)
	if _, ok := row.Changes["groupIds"]; ok {
		t.Fatalf("changes = %s, the same set must record no groupIds key", row.RawChanges)
	}
	if len(row.Changes) != 0 {
		t.Fatalf("changes = %s, want an empty document", row.RawChanges)
	}

	// A nil GroupIDs leaves membership alone, so only displayName changes.
	if _, err := service.UpdateUser(ctx, nil, app.UpdateUserInput{
		ID: user.ID, DisplayName: "Nama Baru", IsActive: true,
	}); err != nil {
		t.Fatalf("update without groupIds: %v", err)
	}

	row = latestAuditRow(t, pool, domain.EntityUser, user.ID)
	if _, ok := row.Changes["groupIds"]; ok {
		t.Fatalf("changes = %s, a nil GroupIDs must record no groupIds key", row.RawChanges)
	}
	if _, ok := row.Changes["displayName"]; !ok {
		t.Fatalf("changes = %s, want the displayName key", row.RawChanges)
	}
}

func TestCreateUser_RecordsSessionActorOnRowAndAudit(t *testing.T) {
	ctx := context.Background()
	service, pool := newService(t)
	actor := newActorUser(t, service, "audit.pencipta", "Uji Pencipta")
	session := app.SessionContext{
		UserID:      actor.ID,
		CompanyID:   actor.CompanyID,
		DisplayName: actor.DisplayName,
	}

	created, err := service.CreateUser(ctx, &session, app.CreateUserInput{
		CompanyID:   ids.DefaultCompanyID,
		Username:    "pengguna.uji",
		DisplayName: "Pengguna Uji",
		Password:    testPassword,
	})
	if err != nil {
		t.Fatalf("create user: %v", err)
	}
	if created.CreatedBy == nil || created.CreatedBy.ID != session.UserID ||
		created.CreatedBy.DisplayName != session.DisplayName {
		t.Fatalf("createdBy on result = %+v, want %+v", created.CreatedBy, session)
	}
	if created.UpdatedBy == nil || created.UpdatedBy.ID != session.UserID {
		t.Fatalf("updatedBy on result = %+v, want the creator", created.UpdatedBy)
	}

	createdBy, updatedBy, createdName, updatedName := userRowActors(t, pool, created.ID)
	if createdBy != session.UserID.String() || updatedBy != session.UserID.String() ||
		createdName != session.DisplayName || updatedName != session.DisplayName {
		t.Fatalf("stored actors = %s/%s (%q/%q), want %s", createdBy, updatedBy,
			createdName, updatedName, session.UserID)
	}

	row := latestAuditRow(t, pool, domain.EntityUser, created.ID)
	if row.Action != domain.ActionCreate || row.ActorID == nil || *row.ActorID != session.UserID {
		t.Fatalf("audit row = %+v, want create by %s", row, session.UserID)
	}
	if createdBy != row.ActorID.String() || updatedBy != row.ActorID.String() {
		t.Fatalf("actor columns %s/%s do not match audit actor %s", createdBy, updatedBy, row.ActorID)
	}
}

func TestUpdateUser_KeepsCreatorAndChangesUpdater(t *testing.T) {
	ctx := context.Background()
	service, pool := newService(t)
	creator := newActorUser(t, service, "audit.creator", "Uji Pencipta")
	creatorSession := app.SessionContext{
		UserID: creator.ID, CompanyID: creator.CompanyID, DisplayName: creator.DisplayName,
	}
	user, err := service.CreateUser(ctx, &creatorSession, app.CreateUserInput{
		CompanyID:   ids.DefaultCompanyID,
		Username:    "anggota.aktor",
		DisplayName: "Anggota Awal",
		Password:    testPassword,
	})
	if err != nil {
		t.Fatalf("create user: %v", err)
	}

	updater := newActorUser(t, service, "audit.updater", "Uji Pengubah")
	updaterSession := app.SessionContext{
		UserID: updater.ID, CompanyID: updater.CompanyID, DisplayName: updater.DisplayName,
	}
	updated, err := service.UpdateUser(ctx, &updaterSession, app.UpdateUserInput{
		ID: user.ID, DisplayName: "Anggota Diubah", IsActive: true,
	})
	if err != nil {
		t.Fatalf("update user: %v", err)
	}
	if updated.CreatedBy == nil || updated.CreatedBy.ID != creatorSession.UserID ||
		updated.CreatedBy.DisplayName != creatorSession.DisplayName {
		t.Fatalf("createdBy changed on update: %+v", updated.CreatedBy)
	}
	if updated.UpdatedBy == nil || updated.UpdatedBy.ID != updaterSession.UserID ||
		updated.UpdatedBy.DisplayName != updaterSession.DisplayName {
		t.Fatalf("updatedBy = %+v, want %+v", updated.UpdatedBy, updaterSession)
	}

	createdBy, updatedBy, _, updatedName := userRowActors(t, pool, user.ID)
	if createdBy != creatorSession.UserID.String() || updatedBy != updaterSession.UserID.String() ||
		updatedName != updaterSession.DisplayName {
		t.Fatalf("stored actors = %s/%s (%q), want %s/%s", createdBy, updatedBy,
			updatedName, creatorSession.UserID, updaterSession.UserID)
	}

	row := latestAuditRow(t, pool, domain.EntityUser, user.ID)
	if row.Action != domain.ActionUpdate || row.ActorID == nil || *row.ActorID != updaterSession.UserID {
		t.Fatalf("audit row = %+v, want update by %s", row, updaterSession.UserID)
	}
	if createdBy != creatorSession.UserID.String() || updatedBy != row.ActorID.String() {
		t.Fatalf("actor columns %s/%s disagree with audit actor %s", createdBy, updatedBy, row.ActorID)
	}
}
