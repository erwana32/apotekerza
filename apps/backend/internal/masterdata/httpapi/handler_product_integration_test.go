//go:build integration

package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/erwana32/apotekerza/internal/identity"
	"github.com/erwana32/apotekerza/internal/masterdata"
	masterdataapp "github.com/erwana32/apotekerza/internal/masterdata/app"
	"github.com/erwana32/apotekerza/internal/platform/http/gen"
	"github.com/erwana32/apotekerza/internal/platform/ids"
	"github.com/erwana32/apotekerza/internal/platform/testutil"
)

// TestMain stops the package's shared PostgreSQL container after the tests.
func TestMain(m *testing.M) { os.Exit(testutil.RunMain(m)) }

// auditRecorder writes to the real audit table in the caller's transaction.
type auditRecorder struct{}

func (auditRecorder) RecordAuditTx(ctx context.Context, tx pgx.Tx, event masterdataapp.AuditEvent) error {
	changes, err := json.Marshal(event.Changes)
	if err != nil {
		return err
	}
	id, err := uuid.NewV7()
	if err != nil {
		return err
	}
	_, err = tx.Exec(ctx, `
		INSERT INTO id_audit_log (id, company_id, actor_user_id, action, entity, entity_id, changes)
		VALUES ($1, $2, $3, $4, $5, $6, $7)`,
		id, event.CompanyID, event.ActorUserID, event.Action, event.Entity, event.EntityID, changes)
	return err
}

func newHandler(t *testing.T) (*Handler, *pgxpool.Pool, identity.Session) {
	t.Helper()
	pool := testutil.NewDatabase(t)
	h := NewHandler(masterdata.New(masterdataapp.NewService(pool, auditRecorder{})))

	userID, err := uuid.NewV7()
	if err != nil {
		t.Fatalf("generate user id: %v", err)
	}
	if _, err := pool.Exec(context.Background(), `
		INSERT INTO id_users (id, company_id, username, password_hash, display_name, is_active)
		VALUES ($1, $2, 'uji.handler', 'test-hash', 'Uji Handler', true)`,
		userID, ids.DefaultCompanyID); err != nil {
		t.Fatalf("insert user: %v", err)
	}
	return h, pool, identity.Session{
		UserID:      userID,
		CompanyID:   ids.DefaultCompanyID,
		DisplayName: "Uji Handler",
	}
}

// seededUnitID reads the id of a starter unit of the default company by name. The
// migration seeds the list, so a request refers to a unit by id.
func seededUnitID(t *testing.T, pool *pgxpool.Pool, name string) openapi_types.UUID {
	t.Helper()
	var id uuid.UUID
	if err := pool.QueryRow(context.Background(),
		`SELECT id FROM ms_units WHERE company_id = $1 AND lower(name) = lower($2)`,
		ids.DefaultCompanyID, name).Scan(&id); err != nil {
		t.Fatalf("seeded unit %q: %v", name, err)
	}
	return openapi_types.UUID(id)
}

func newProductBody(t *testing.T, pool *pgxpool.Pool) *gen.CreateProductRequest {
	t.Helper()
	return &gen.CreateProductRequest{
		Code:                "obt-0001",
		Name:                "Paracetamol 500 mg",
		ProductType:         gen.ProductType("drug"),
		DrugClass:           ptr(gen.DrugClass("otc")),
		TracksBatch:         true,
		IsSold:              true,
		ReferenceCostAmount: "500.00",
		Units: []gen.ProductUnitInput{
			{UnitId: seededUnitID(t, pool, "Tablet"), ConversionFactor: 1, SellingPriceAmount: "500.00"},
			{UnitId: seededUnitID(t, pool, "Strip"), ConversionFactor: 10, SellingPriceAmount: "4500.00"},
		},
	}
}

func ptr[T any](value T) *T { return &value }

func TestCreateProduct_UsesSessionActorForCreatedByAndUpdatedBy(t *testing.T) {
	ctx := context.Background()
	h, pool, session := newHandler(t)
	ctx = identity.WithSession(ctx, session)

	response, err := h.CreateProduct(ctx, gen.CreateProductRequestObject{Body: newProductBody(t, pool)})
	if err != nil {
		t.Fatalf("create product: %v", err)
	}
	created, ok := response.(gen.CreateProduct201JSONResponse)
	if !ok {
		t.Fatalf("response = %T", response)
	}
	if created.CreatedBy == nil || created.CreatedBy.DisplayName != session.DisplayName ||
		uuid.UUID(created.CreatedBy.Id) != session.UserID {
		t.Fatalf("createdBy = %+v", created.CreatedBy)
	}
	if created.UpdatedBy == nil || created.UpdatedBy.DisplayName != session.DisplayName {
		t.Fatalf("updatedBy = %+v", created.UpdatedBy)
	}
	if created.Code != "OBT-0001" {
		t.Fatalf("code = %q, want normalized OBT-0001", created.Code)
	}

	read, err := h.GetProduct(ctx, gen.GetProductRequestObject{ProductId: gen.ProductId(created.Id)})
	if err != nil {
		t.Fatalf("get product: %v", err)
	}
	stored := read.(gen.GetProduct200JSONResponse)
	if stored.CreatedBy == nil || stored.CreatedBy.DisplayName != session.DisplayName ||
		stored.UpdatedBy == nil || stored.UpdatedBy.DisplayName != session.DisplayName {
		t.Fatalf("joined actors = %+v / %+v", stored.CreatedBy, stored.UpdatedBy)
	}
}

func TestActorFrom_WithoutSessionFailsClosed(t *testing.T) {
	_, err := actorFrom(context.Background())
	if !errors.Is(err, identity.ErrSessionExpired) {
		t.Fatalf("actorFrom = %v, want ErrSessionExpired", err)
	}
}
