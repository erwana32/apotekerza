//go:build integration

package app_test

import (
	"context"
	"encoding/json"
	"os"
	"strings"
	"sync"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/erwana32/apotekerza/internal/masterdata/app"
	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/platform/ids"
	"github.com/erwana32/apotekerza/internal/platform/money"
	"github.com/erwana32/apotekerza/internal/platform/testutil"
)

// TestMain stops the package's shared PostgreSQL container after the tests.
func TestMain(m *testing.M) { os.Exit(testutil.RunMain(m)) }

// recordingAudit writes the event into the real id_audit_log, inside the
// caller's transaction. The tests then read the same table the history screen
// reads, so an audit row that was written outside the transaction cannot pass.
type recordingAudit struct{}

func (recordingAudit) RecordAuditTx(ctx context.Context, tx pgx.Tx, event app.AuditEvent) error {
	changes, err := json.Marshal(event.Changes)
	if err != nil {
		return err
	}
	id, err := uuid.NewV7()
	if err != nil {
		return err
	}
	_, err = tx.Exec(ctx, `
		INSERT INTO id_audit_log
		    (id, company_id, actor_user_id, action, entity, entity_id, changes)
		VALUES ($1, $2, $3, $4, $5, $6, $7)`,
		id, event.CompanyID, event.ActorUserID, event.Action, event.Entity, event.EntityID, changes)
	return err
}

// failingAudit refuses every event, so a test can check that a failed audit
// rolls the masterdata change back with it.
type failingAudit struct{}

func (failingAudit) RecordAuditTx(context.Context, pgx.Tx, app.AuditEvent) error {
	return errAuditRefused
}

var errAuditRefused = &testError{"audit refused"}

type testError struct{ message string }

func (e *testError) Error() string { return e.message }

// newService returns a service on a fresh migrated database, its pool for raw
// assertions, and a signed-in actor that exists in id_users.
func newService(t *testing.T) (*app.Service, *pgxpool.Pool, app.Actor) {
	t.Helper()
	pool := testutil.NewDatabase(t)
	return app.NewService(pool, recordingAudit{}), pool, newActor(t, pool, "uji.pertama", "Uji Pertama")
}

// newActor inserts a user so the created_by/updated_by and actor_user_id foreign
// keys point at a real row. Its display name is deliberately distinct from the
// first actor, so a later actor shows up as a different "Diubah oleh".
func newActor(t *testing.T, pool *pgxpool.Pool, username, displayName string) app.Actor {
	t.Helper()
	id, err := uuid.NewV7()
	if err != nil {
		t.Fatalf("generate user id: %v", err)
	}
	_, err = pool.Exec(context.Background(), `
		INSERT INTO id_users (id, company_id, username, password_hash, display_name, is_active)
		VALUES ($1, $2, $3, $4, $5, true)`,
		id, ids.DefaultCompanyID, username, "test-hash", displayName)
	if err != nil {
		t.Fatalf("insert actor %s: %v", username, err)
	}
	return app.Actor{UserID: id, CompanyID: ids.DefaultCompanyID, DisplayName: displayName}
}

// newID returns a UUIDv7 for test rows.
func newID(t *testing.T) uuid.UUID {
	t.Helper()
	id, err := uuid.NewV7()
	if err != nil {
		t.Fatalf("generate uuid: %v", err)
	}
	return id
}

// testMoney parses an exact amount or fails the test.
func testMoney(t *testing.T, value string) money.Money {
	t.Helper()
	amount, err := money.NewMoney(value)
	if err != nil {
		t.Fatalf("parse money %q: %v", value, err)
	}
	return amount
}

var (
	seededUnitsOnce sync.Once
	seededUnits     map[string]uuid.UUID
)

// seededUnit returns the id of a starter unit of the default company by name,
// case-insensitively. The migration seeds the list once into the template
// database that every test clones, so the ids are the same in every test.
func seededUnit(t *testing.T, name string) uuid.UUID {
	t.Helper()
	seededUnitsOnce.Do(func() {
		pool := testutil.NewDatabase(t)
		rows, err := pool.Query(context.Background(), `SELECT id, lower(name) FROM ms_units WHERE company_id = $1`, ids.DefaultCompanyID)
		if err != nil {
			t.Fatalf("read seeded units: %v", err)
		}
		defer rows.Close()
		seededUnits = map[string]uuid.UUID{}
		for rows.Next() {
			var id uuid.UUID
			var lowered string
			if err := rows.Scan(&id, &lowered); err != nil {
				t.Fatalf("scan seeded unit: %v", err)
			}
			seededUnits[lowered] = id
		}
	})
	id, ok := seededUnits[strings.ToLower(name)]
	if !ok {
		t.Fatalf("no seeded unit named %q", name)
	}
	return id
}

// productInput returns a valid drug with a tablet/strip unit set.
func productInput(t *testing.T, code string) app.ProductInput {
	t.Helper()
	otc := domain.DrugClassOTC
	return app.ProductInput{
		Code:                 code,
		Name:                 "Paracetamol 500 mg",
		ProductType:          domain.ProductTypeDrug,
		DrugClass:            &otc,
		RequiresPrescription: false,
		TracksBatch:          true,
		IsSold:               true,
		ReferenceCost:        mustMoney("500.00"),
		BuyPeriodDays:        30,
		Units: []app.ProductUnitInput{
			{UnitID: seededUnit(t, "Tablet"), ConversionFactor: 1, SellingPrice: mustMoney("500.00")},
			{UnitID: seededUnit(t, "Strip"), ConversionFactor: 10, SellingPrice: mustMoney("4500.00")},
		},
	}
}

// mustMoney parses a literal for a package-level test input; every value passed
// here is a constant written in the test, so a failure means a broken test.
func mustMoney(value string) money.Money {
	amount, err := money.NewMoney(value)
	if err != nil {
		panic("invalid test money literal: " + value)
	}
	return amount
}

// auditEvent is one row of the real audit table, as the history screen reads it.
type auditEvent struct {
	ActorID *uuid.UUID
	Action  string
	Entity  string
	Changes map[string]any
}

// auditEvents reads the history of one record, oldest first.
func auditEvents(t *testing.T, pool *pgxpool.Pool, entity string, entityID uuid.UUID) []auditEvent {
	t.Helper()
	rows, err := pool.Query(context.Background(), `
		SELECT actor_user_id, action, entity, changes
		FROM id_audit_log
		WHERE entity = $1 AND entity_id = $2
		ORDER BY created_at, id`, entity, entityID)
	if err != nil {
		t.Fatalf("read audit events: %v", err)
	}
	defer rows.Close()

	var events []auditEvent
	for rows.Next() {
		var event auditEvent
		var changes []byte
		if err := rows.Scan(&event.ActorID, &event.Action, &event.Entity, &changes); err != nil {
			t.Fatalf("scan audit event: %v", err)
		}
		if err := json.Unmarshal(changes, &event.Changes); err != nil {
			t.Fatalf("decode audit changes: %v", err)
		}
		events = append(events, event)
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("iterate audit events: %v", err)
	}
	return events
}

// wantCode checks the stable API code of a domain error.
func wantCode(t *testing.T, err error, code string) {
	t.Helper()
	if err == nil {
		t.Fatalf("expected error %s, got nil", code)
	}
	apiErr, ok := err.(interface{ Code() string })
	if !ok || apiErr.Code() != code {
		t.Fatalf("error = %v (%T), want code %s", err, err, code)
	}
}
