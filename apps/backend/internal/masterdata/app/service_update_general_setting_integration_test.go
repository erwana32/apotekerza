//go:build integration

package app_test

import (
	"context"
	"errors"
	"testing"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/masterdata/app"
	"github.com/erwana32/apotekerza/internal/masterdata/domain"
)

func TestUpdateGeneralSettings_SavesAndAuditsOnlyChanges(t *testing.T) {
	ctx := context.Background()
	service, pool, actor := newService(t)
	audits := func() (count int) {
		if err := pool.QueryRow(ctx,
			`SELECT count(*) FROM id_audit_log WHERE entity = 'general_settings' AND entity_id = $1`,
			actor.CompanyID).Scan(&count); err != nil {
			t.Fatalf("count audit: %v", err)
		}
		return count
	}
	read := func() app.GeneralSettings {
		settings, err := service.GetGeneralSettings(ctx, actor.CompanyID)
		if err != nil {
			t.Fatalf("get: %v", err)
		}
		return settings
	}

	defaults := app.GeneralSettings{ReceiptMinExpiryMonths: 3, SaleMinExpiryMonths: 3}
	if got := read(); got != defaults {
		t.Fatalf("before any save = %+v, want both blocks off and 3 months", got)
	}
	want := app.GeneralSettings{BlockReceiptNearExpiry: true, ReceiptMinExpiryMonths: 12, SaleMinExpiryMonths: 0}
	for range 2 {
		if _, err := service.UpdateGeneralSettings(ctx, actor, want); err != nil {
			t.Fatalf("save: %v", err)
		}
	}
	if got := read(); got != want || audits() != 1 {
		t.Fatalf("after saving twice = %+v with %d audit rows, want %+v and 1", got, audits(), want)
	}
	for _, wrong := range []app.GeneralSettings{{ReceiptMinExpiryMonths: -1}, {SaleMinExpiryMonths: 121}} {
		_, err := service.UpdateGeneralSettings(ctx, actor, wrong)
		var domainErr *domain.Error
		if !errors.As(err, &domainErr) || domainErr.Code() != "VALIDATION_FAILED" {
			t.Errorf("%+v: error = %v, want VALIDATION_FAILED", wrong, err)
		}
	}
	if got := read(); got != want {
		t.Fatalf("a refused save changed the settings: %+v", got)
	}
}

func TestUpdateGeneralSettings_DefaultTaxRule(t *testing.T) {
	ctx := context.Background()
	service, pool, actor := newService(t)
	active, inactive := uuid.New(), uuid.New()
	for id, isActive := range map[uuid.UUID]bool{active: true, inactive: false} {
		if _, err := pool.Exec(ctx, `INSERT INTO ms_tax_rules (id, name, rate_percent, is_active)
			VALUES ($1, $2, 11, $3)`, id, "Pajak "+id.String(), isActive); err != nil {
			t.Fatalf("seed: %v", err)
		}
	}
	save := func(rule *uuid.UUID) (*uuid.UUID, error) {
		if _, err := service.UpdateGeneralSettings(ctx, actor, app.GeneralSettings{DefaultTaxRuleID: rule}); err != nil {
			return nil, err
		}
		got, err := service.GetGeneralSettings(ctx, actor.CompanyID)
		return got.DefaultTaxRuleID, err
	}

	if got, err := save(&active); err != nil || got == nil || *got != active {
		t.Fatalf("set = %v, %v", got, err)
	}
	unknown := uuid.New()
	for _, wrong := range []*uuid.UUID{&inactive, &unknown} {
		var domainErr *domain.Error
		if _, err := save(wrong); !errors.As(err, &domainErr) || domainErr.Code() != "VALIDATION_FAILED" {
			t.Errorf("%s: error = %v, want VALIDATION_FAILED", wrong, err)
		}
	}
	if got, err := save(nil); err != nil || got != nil {
		t.Fatalf("clear = %v, %v", got, err)
	}
}
