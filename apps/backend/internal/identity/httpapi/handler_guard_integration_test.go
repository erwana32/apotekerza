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

	req := httptest.NewRequest(nethttp.MethodPost, "/api/v1/identity/users/"+uuid.NewString()+"/password", nil)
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
// from api/openapi.yaml: a signed-in user without identity.user.write must be
// refused before the handler runs, while the permission they do hold still works.
func TestGuard_ResetUserPasswordRequiresUserWrite(t *testing.T) {
	ctx := context.Background()
	pool := testutil.NewDatabase(t)
	service := app.NewService(pool, app.NewPermissionRegistry(), clock.System())

	const password = "sandi-yang-cukup-panjang"
	group, err := service.CreateAccessGroup(ctx, nil, app.CreateAccessGroupInput{
		Name:        "Kasir Uji",
		Permissions: []string{"identity.user.read"},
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
		t.Fatal("the handler must not run without identity.user.write")
	}

	// The permission the user does hold still passes the same guard, so the
	// refusal above is about this operation, not about the session.
	status, _, reached = driveGuard(t, middleware, "GetMe", login.Token)
	if status != nethttp.StatusOK || !reached {
		t.Fatalf("GetMe: status = %d reached = %v, want 200 and reached", status, reached)
	}
}
