//go:build integration

package httpapi

import (
	"context"
	"encoding/json"
	nethttp "net/http"
	"net/http/httptest"
	"os"
	"testing"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/identity/app"
	"github.com/erwana32/apotekerza/internal/platform/clock"
	"github.com/erwana32/apotekerza/internal/platform/http/gen"
	"github.com/erwana32/apotekerza/internal/platform/ids"
	"github.com/erwana32/apotekerza/internal/platform/testutil"
)

// TestMain stops the package's shared PostgreSQL container after the tests.
func TestMain(m *testing.M) { os.Exit(testutil.RunMain(m)) }

// driveGuard sends one request through the real guard and returns the status,
// the error body, and whether the wrapped handler was reached.
func driveGuard(t *testing.T, middleware gen.StrictMiddlewareFunc, operationID, token string) (int, gen.Error, bool) {
	t.Helper()

	reached := false
	handler := middleware(func(ctx context.Context, w nethttp.ResponseWriter, r *nethttp.Request, request any) (any, error) {
		reached = true
		return "ok", nil
	}, operationID)

	req := httptest.NewRequest(nethttp.MethodPost, "/api/v1/id/users/"+uuid.NewString()+"/password", nil)
	req.AddCookie(&nethttp.Cookie{Name: SessionCookieName, Value: token})
	rec := httptest.NewRecorder()

	if _, err := handler(req.Context(), rec, req, nil); err != nil {
		WriteDomainError(rec, req, err)
	}

	var body gen.Error
	if rec.Body.Len() > 0 {
		if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
			t.Fatalf("error body is not JSON: %v (%s)", err, rec.Body.String())
		}
	}
	return rec.Code, body, reached
}

// TestGuard_ResetUserPasswordRequiresUserWrite drives the real permission table
// from api/openapi.yaml: a signed-in user without id.user.write must be
// refused before the handler runs, while the permission they do hold still works.
func TestGuard_ResetUserPasswordRequiresUserWrite(t *testing.T) {
	ctx := context.Background()
	pool := testutil.NewDatabase(t)
	service := app.NewService(pool, app.NewPermissionRegistry(), clock.System())

	const password = "sandi-yang-cukup-panjang"
	group, err := service.CreateAccessGroup(ctx, nil, app.CreateAccessGroupInput{
		Name:        "Kasir Uji",
		Permissions: []string{"id.user.read"},
	})
	if err != nil {
		t.Fatalf("create group: %v", err)
	}
	if _, err := service.CreateUser(ctx, nil, app.CreateUserInput{
		CompanyID:   ids.DefaultCompanyID,
		Username:    "kasir.guard",
		DisplayName: "Kasir Uji",
		Password:    password,
		GroupIDs:    []uuid.UUID{group.ID},
	}); err != nil {
		t.Fatalf("create user: %v", err)
	}
	login, err := service.Authenticate(ctx, "kasir.guard", password)
	if err != nil {
		t.Fatalf("authenticate: %v", err)
	}

	middleware := NewGuard(service, app.NewPermissionRegistry().Rules())

	status, body, reached := driveGuard(t, middleware, "ResetUserPassword", login.Token)
	if status != nethttp.StatusForbidden {
		t.Fatalf("status = %d, want 403", status)
	}
	if body.Code != "PERMISSION_DENIED" {
		t.Fatalf("code = %q, want PERMISSION_DENIED", body.Code)
	}
	if reached {
		t.Fatal("the handler must not run without id.user.write")
	}

	// The permission the user does hold still passes the same guard, so the
	// refusal above is about this operation, not about the session.
	status, _, reached = driveGuard(t, middleware, "GetMe", login.Token)
	if status != nethttp.StatusOK || !reached {
		t.Fatalf("GetMe: status = %d reached = %v, want 200 and reached", status, reached)
	}
}

// loginWithPermissions creates a group holding exactly the given permissions and
// a user in it, and returns that user's session token.
func loginWithPermissions(t *testing.T, service *app.Service, username string, permissions ...string) string {
	t.Helper()
	ctx := context.Background()
	const password = "sandi-yang-cukup-panjang"
	group, err := service.CreateAccessGroup(ctx, nil, app.CreateAccessGroupInput{
		Name:        "Grup " + username,
		Permissions: permissions,
	})
	if err != nil {
		t.Fatalf("create group for %s: %v", username, err)
	}
	if _, err := service.CreateUser(ctx, nil, app.CreateUserInput{
		CompanyID:   ids.DefaultCompanyID,
		Username:    username,
		DisplayName: username,
		Password:    password,
		GroupIDs:    []uuid.UUID{group.ID},
	}); err != nil {
		t.Fatalf("create user %s: %v", username, err)
	}
	login, err := service.Authenticate(ctx, username, password)
	if err != nil {
		t.Fatalf("authenticate %s: %v", username, err)
	}
	return login.Token
}

// TestGuard_ProductCategoryAndUnitOperationsRequireTheirPermission checks the
// eight operations of the two small masters against the real permission table of
// api/openapi.yaml: each needs exactly the permission the spec declares, a user
// who can only read is refused every write, and the permission of the other
// master does not help.
func TestGuard_ProductCategoryAndUnitOperationsRequireTheirPermission(t *testing.T) {
	pool := testutil.NewDatabase(t)
	service := app.NewService(pool, app.NewPermissionRegistry(), clock.System())
	rules := app.NewPermissionRegistry().Rules()
	middleware := NewGuard(service, rules)

	operations := []struct {
		id   string
		want string
	}{
		{"ListProductCategories", "ms.category.read"},
		{"GetProductCategory", "ms.category.read"},
		{"CreateProductCategory", "ms.category.write"},
		{"UpdateProductCategory", "ms.category.write"},
		{"ListUnits", "ms.unit.read"},
		{"GetUnit", "ms.unit.read"},
		{"CreateUnit", "ms.unit.write"},
		{"UpdateUnit", "ms.unit.write"},
	}
	for _, op := range operations {
		got, guarded := rules.Permission(op.id)
		if !guarded || got != op.want {
			t.Fatalf("%s requires %q (guarded %v), want %q", op.id, got, guarded, op.want)
		}
	}

	readers := loginWithPermissions(t, service, "pembaca.master", "ms.category.read", "ms.unit.read")
	categoryWriter := loginWithPermissions(t, service, "penulis.kategori", "ms.category.write")
	nobody := loginWithPermissions(t, service, "tanpa.izin", "id.user.read")

	for _, op := range operations {
		isWrite := op.want[len(op.want)-5:] == "write"

		status, body, reached := driveGuard(t, middleware, op.id, readers)
		if isWrite && (status != nethttp.StatusForbidden || body.Code != "PERMISSION_DENIED" || reached) {
			t.Errorf("%s with read permissions only: status %d code %q reached %v, want 403 PERMISSION_DENIED and not reached", op.id, status, body.Code, reached)
		}
		if !isWrite && (status != nethttp.StatusOK || !reached) {
			t.Errorf("%s with read permissions: status %d reached %v, want 200 and reached", op.id, status, reached)
		}

		status, _, reached = driveGuard(t, middleware, op.id, nobody)
		if status != nethttp.StatusForbidden || reached {
			t.Errorf("%s with unrelated permissions: status %d reached %v, want 403 and not reached", op.id, status, reached)
		}

		// The write permission of the category master opens the category writes
		// and nothing of the unit master.
		status, _, reached = driveGuard(t, middleware, op.id, categoryWriter)
		wantOpen := op.want == "ms.category.write"
		if wantOpen != (status == nethttp.StatusOK && reached) {
			t.Errorf("%s with ms.category.write: status %d reached %v, want open = %v", op.id, status, reached, wantOpen)
		}
	}

	// Without a session nothing is served.
	for _, op := range operations {
		if status, _, reached := driveGuard(t, middleware, op.id, ""); status != nethttp.StatusUnauthorized || reached {
			t.Errorf("%s without a session: status %d reached %v, want 401 and not reached", op.id, status, reached)
		}
	}
}
