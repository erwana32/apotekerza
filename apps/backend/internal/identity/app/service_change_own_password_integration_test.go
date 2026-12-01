//go:build integration

package app_test

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/erwana32/apotekerza/internal/identity/app"
	"github.com/erwana32/apotekerza/internal/identity/domain"
)

// signIn authenticates and returns the raw token plus the session context the
// guard would build from it.
func signIn(t *testing.T, service *app.Service, username, password string) (string, app.SessionContext) {
	t.Helper()
	result, err := service.Authenticate(context.Background(), username, password)
	if err != nil {
		t.Fatalf("authenticate %s: %v", username, err)
	}
	session, err := service.CurrentSession(context.Background(), result.Token)
	if err != nil {
		t.Fatalf("current session: %v", err)
	}
	return result.Token, session
}

func TestChangeOwnPassword_RejectsWrongCurrentPassword(t *testing.T) {
	ctx := context.Background()
	service, _ := newService(t)
	newUser(t, service, "ganti.salah", nil)
	_, session := signIn(t, service, "ganti.salah", testPassword)

	err := service.ChangeOwnPassword(ctx, &session, "bukan-sandi-ini", "sandi-baru-panjang")
	if !errors.Is(err, domain.ErrInvalidCredentials) {
		t.Fatalf("error = %v, want ErrInvalidCredentials", err)
	}

	// The password must be unchanged after a refused attempt.
	if _, err := service.Authenticate(ctx, "ganti.salah", testPassword); err != nil {
		t.Fatalf("original password stopped working: %v", err)
	}
}

func TestChangeOwnPassword_RotatesPassword(t *testing.T) {
	ctx := context.Background()
	service, _ := newService(t)
	newUser(t, service, "ganti.sukses", nil)
	_, session := signIn(t, service, "ganti.sukses", testPassword)

	const newPassword = "sandi-yang-baru"
	if err := service.ChangeOwnPassword(ctx, &session, testPassword, newPassword); err != nil {
		t.Fatalf("change own password: %v", err)
	}

	if _, err := service.Authenticate(ctx, "ganti.sukses", testPassword); !errors.Is(err, domain.ErrInvalidCredentials) {
		t.Fatalf("old password error = %v, want ErrInvalidCredentials", err)
	}
	if _, err := service.Authenticate(ctx, "ganti.sukses", newPassword); err != nil {
		t.Fatalf("new password does not work: %v", err)
	}
}

func TestChangeOwnPassword_RevokesOtherSessionsAndKeepsCurrent(t *testing.T) {
	ctx := context.Background()
	service, _ := newService(t)
	newUser(t, service, "ganti.dua.sesi", nil)

	currentToken, session := signIn(t, service, "ganti.dua.sesi", testPassword)
	otherToken, _ := signIn(t, service, "ganti.dua.sesi", testPassword)

	if err := service.ChangeOwnPassword(ctx, &session, testPassword, "sandi-yang-baru"); err != nil {
		t.Fatalf("change own password: %v", err)
	}

	if _, err := service.CurrentSession(ctx, currentToken); err != nil {
		t.Fatalf("the session that changed the password must stay valid: %v", err)
	}
	if _, err := service.CurrentSession(ctx, otherToken); !errors.Is(err, domain.ErrSessionExpired) {
		t.Fatalf("other session error = %v, want ErrSessionExpired", err)
	}
}

func TestChangeOwnPassword_RejectsShortPassword(t *testing.T) {
	ctx := context.Background()
	service, _ := newService(t)
	newUser(t, service, "ganti.pendek", nil)
	_, session := signIn(t, service, "ganti.pendek", testPassword)

	err := service.ChangeOwnPassword(ctx, &session, testPassword, "pendek")
	if !isCode(err, "VALIDATION_FAILED") {
		t.Fatalf("short password error = %v, want VALIDATION_FAILED", err)
	}
}

func TestChangeOwnPassword_AuditNamesFieldOnly(t *testing.T) {
	ctx := context.Background()
	service, pool := newService(t)
	user := newUser(t, service, "ganti.audit", nil)
	_, session := signIn(t, service, "ganti.audit", testPassword)

	const newPassword = "sandi-yang-baru"
	if err := service.ChangeOwnPassword(ctx, &session, testPassword, newPassword); err != nil {
		t.Fatalf("change own password: %v", err)
	}

	var changes string
	if err := pool.QueryRow(ctx,
		`SELECT changes::text FROM identity_audit_log
		 WHERE entity = 'user' AND entity_id = $1
		 ORDER BY id DESC LIMIT 1`, user.ID).Scan(&changes); err != nil {
		t.Fatalf("read audit row: %v", err)
	}
	if !strings.Contains(changes, `"password"`) {
		t.Fatalf("changes = %s, want the password field named", changes)
	}
	if strings.Contains(changes, newPassword) {
		t.Fatalf("changes = %s, must not contain the password", changes)
	}
	if strings.Contains(changes, "$argon2id") {
		t.Fatalf("changes = %s, must not contain the password hash", changes)
	}
}
