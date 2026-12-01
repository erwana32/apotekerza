//go:build integration

package app_test

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/identity/domain"
)

func TestResetUserPassword_RejectsUnknownUser(t *testing.T) {
	ctx := context.Background()
	service, _ := newService(t)

	err := service.ResetUserPassword(ctx, nil, uuid.New(), "sandi-baru-reset")
	if !errors.Is(err, domain.ErrUserNotFound) {
		t.Fatalf("error = %v, want ErrUserNotFound", err)
	}
}

func TestResetUserPassword_SetsNewPasswordAndRevokesEverySession(t *testing.T) {
	ctx := context.Background()
	service, _ := newService(t)
	newUser(t, service, "reset.admin", nil)
	target := newUser(t, service, "reset.target", nil)

	adminToken, adminSession := signIn(t, service, "reset.admin", testPassword)
	targetTokenOne, _ := signIn(t, service, "reset.target", testPassword)
	targetTokenTwo, _ := signIn(t, service, "reset.target", testPassword)

	const newPassword = "sandi-hasil-reset"
	if err := service.ResetUserPassword(ctx, &adminSession, target.ID, newPassword); err != nil {
		t.Fatalf("reset password: %v", err)
	}

	if _, err := service.Authenticate(ctx, "reset.target", testPassword); !errors.Is(err, domain.ErrInvalidCredentials) {
		t.Fatalf("old password error = %v, want ErrInvalidCredentials", err)
	}
	if _, err := service.Authenticate(ctx, "reset.target", newPassword); err != nil {
		t.Fatalf("new password does not work: %v", err)
	}

	if _, err := service.CurrentSession(ctx, targetTokenOne); !errors.Is(err, domain.ErrSessionExpired) {
		t.Fatalf("first target session error = %v, want ErrSessionExpired", err)
	}
	if _, err := service.CurrentSession(ctx, targetTokenTwo); !errors.Is(err, domain.ErrSessionExpired) {
		t.Fatalf("second target session error = %v, want ErrSessionExpired", err)
	}

	// Resetting another user must not sign the Administrator out.
	if _, err := service.CurrentSession(ctx, adminToken); err != nil {
		t.Fatalf("administrator session must stay valid: %v", err)
	}
}

func TestResetUserPassword_RevokesTheActorsSessionToo(t *testing.T) {
	ctx := context.Background()
	service, _ := newService(t)
	user := newUser(t, service, "reset.diri.sendiri", nil)
	token, session := signIn(t, service, "reset.diri.sendiri", testPassword)

	if err := service.ResetUserPassword(ctx, &session, user.ID, "sandi-hasil-reset"); err != nil {
		t.Fatalf("reset password: %v", err)
	}

	if _, err := service.CurrentSession(ctx, token); !errors.Is(err, domain.ErrSessionExpired) {
		t.Fatalf("session error = %v, want ErrSessionExpired (every session is revoked)", err)
	}
}

func TestResetUserPassword_RejectsShortPassword(t *testing.T) {
	ctx := context.Background()
	service, _ := newService(t)
	target := newUser(t, service, "reset.pendek", nil)

	err := service.ResetUserPassword(ctx, nil, target.ID, "pendek")
	if !isCode(err, "VALIDATION_FAILED") {
		t.Fatalf("short password error = %v, want VALIDATION_FAILED", err)
	}
}

func TestResetUserPassword_AuditNamesFieldOnlyAndRecordsActor(t *testing.T) {
	ctx := context.Background()
	service, pool := newService(t)
	admin := newUser(t, service, "reset.audit.admin", nil)
	target := newUser(t, service, "reset.audit.target", nil)
	_, adminSession := signIn(t, service, "reset.audit.admin", testPassword)

	const newPassword = "sandi-hasil-reset"
	if err := service.ResetUserPassword(ctx, &adminSession, target.ID, newPassword); err != nil {
		t.Fatalf("reset password: %v", err)
	}

	var changes string
	var actorID *uuid.UUID
	if err := pool.QueryRow(ctx,
		`SELECT changes::text, actor_user_id FROM identity_audit_log
		 WHERE entity = 'user' AND entity_id = $1
		 ORDER BY id DESC LIMIT 1`, target.ID).Scan(&changes, &actorID); err != nil {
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
	if actorID == nil || *actorID != admin.ID {
		t.Fatalf("actor = %v, want the administrator %s", actorID, admin.ID)
	}
}
