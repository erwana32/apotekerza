//go:build integration

package app_test

import (
	"context"
	"testing"

	"github.com/shopspring/decimal"

	"github.com/erwana32/apotekerza/internal/masterdata/app"
	"github.com/erwana32/apotekerza/internal/masterdata/domain"
)

func mustPercent(t *testing.T, value string) decimal.Decimal {
	t.Helper()
	rate, err := decimal.NewFromString(value)
	if err != nil {
		t.Fatalf("parse percent %q: %v", value, err)
	}
	return rate
}

func TestCreateAndDeactivateTaxRule_KeepsItReadableAndRecordsActors(t *testing.T) {
	ctx := context.Background()
	service, pool, creator := newService(t)
	updater := newActor(t, pool, "uji.pajak", "Uji Pajak")

	in := app.TaxRuleInput{Name: "PPN 11%", RatePercent: mustPercent(t, "11.00"), IsActive: true}
	created, err := service.CreateTaxRule(ctx, creator, in)
	if err != nil {
		t.Fatalf("create tax rule: %v", err)
	}
	if created.CreatedBy == nil || created.CreatedBy.ID != creator.UserID || created.UpdatedBy == nil {
		t.Fatalf("actors on create = %+v / %+v", created.CreatedBy, created.UpdatedBy)
	}

	in.IsActive = false
	updated, err := service.UpdateTaxRule(ctx, updater, created.ID, in)
	if err != nil {
		t.Fatalf("deactivate tax rule: %v", err)
	}
	if updated.CreatedBy == nil || updated.CreatedBy.ID != creator.UserID ||
		updated.UpdatedBy == nil || updated.UpdatedBy.ID != updater.UserID {
		t.Fatalf("actors on deactivate = %+v / %+v", updated.CreatedBy, updated.UpdatedBy)
	}

	rules, err := service.ListTaxRules(ctx)
	if err != nil {
		t.Fatalf("list tax rules: %v", err)
	}
	found := false
	for _, rule := range rules {
		if rule.ID == created.ID {
			found = true
			if rule.IsActive || rule.UpdatedBy == nil || rule.UpdatedBy.DisplayName != updater.DisplayName {
				t.Fatalf("listed rule = %+v, want inactive with the last actor", rule)
			}
		}
	}
	if !found {
		t.Fatal("deactivated tax rule disappeared from the list")
	}

	events := auditEvents(t, pool, domain.EntityTaxRule, created.ID)
	if len(events) != 2 || events[0].Action != domain.ActionCreate || events[1].Action != domain.ActionDeactivate {
		t.Fatalf("audit events = %v, want create then deactivate", events)
	}
	var rowCreator, rowUpdater string
	if err := pool.QueryRow(ctx, `
		SELECT created_by::text, updated_by::text FROM masterdata_tax_rules WHERE id = $1`, created.ID).
		Scan(&rowCreator, &rowUpdater); err != nil {
		t.Fatalf("read actor columns: %v", err)
	}
	if rowCreator != events[0].ActorID.String() || rowUpdater != events[1].ActorID.String() {
		t.Fatalf("actor columns %s/%s do not match audit %s/%s",
			rowCreator, rowUpdater, events[0].ActorID, events[1].ActorID)
	}
}

func TestCreateTaxRule_RejectsRateOverOneHundred(t *testing.T) {
	ctx := context.Background()
	service, _, actor := newService(t)

	_, err := service.CreateTaxRule(ctx, actor, app.TaxRuleInput{
		Name: "PPN Salah", RatePercent: mustPercent(t, "101.00"), IsActive: true,
	})
	wantCode(t, err, "VALIDATION_FAILED")
}
