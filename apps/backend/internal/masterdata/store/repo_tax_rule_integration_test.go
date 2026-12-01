//go:build integration

package store_test

import (
	"context"
	"errors"
	"testing"

	"github.com/erwana32/apotekerza/internal/masterdata/store"
	"github.com/erwana32/apotekerza/internal/masterdata/store/gen"
)

func TestTaxRule_InsertGetUpdateAndList(t *testing.T) {
	ctx := context.Background()
	queries := store.New(newMigratedPool(t))

	eleven, err := queries.InsertTaxRule(ctx, gen.InsertTaxRuleParams{
		ID: newID(t), Name: "PPN 11%", RatePercent: mustDecimal(t, "11.00"), IsActive: true,
	})
	if err != nil {
		t.Fatalf("insert tax rule: %v", err)
	}
	if eleven.RatePercent.StringFixed(2) != "11.00" {
		t.Fatalf("rate = %s, want 11.00", eleven.RatePercent.StringFixed(2))
	}

	twelve, err := queries.InsertTaxRule(ctx, gen.InsertTaxRuleParams{
		ID: newID(t), Name: "PPN 12%", RatePercent: mustDecimal(t, "12.00"), IsActive: true,
	})
	if err != nil {
		t.Fatalf("insert second tax rule: %v", err)
	}

	rules, err := queries.ListTaxRules(ctx)
	if err != nil {
		t.Fatalf("list tax rules: %v", err)
	}
	if len(rules) != 2 || rules[0].Name != "PPN 11%" || rules[1].Name != "PPN 12%" {
		t.Fatalf("tax rules = %+v, want ordered by name", rules)
	}

	stored, err := queries.GetTaxRuleByID(ctx, eleven.ID)
	if err != nil {
		t.Fatalf("get tax rule: %v", err)
	}
	if stored.Name != "PPN 11%" {
		t.Fatalf("stored tax rule = %+v", stored)
	}

	updated, err := queries.UpdateTaxRule(ctx, gen.UpdateTaxRuleParams{
		ID: twelve.ID, Name: "PPN 12%", RatePercent: mustDecimal(t, "12.50"), IsActive: false,
	})
	if err != nil {
		t.Fatalf("update tax rule: %v", err)
	}
	if updated.IsActive || updated.RatePercent.StringFixed(2) != "12.50" {
		t.Fatalf("updated tax rule = %+v", updated)
	}

	// The name is unique case-insensitively.
	_, err = queries.InsertTaxRule(ctx, gen.InsertTaxRuleParams{
		ID: newID(t), Name: "ppn 11%", RatePercent: mustDecimal(t, "11.00"), IsActive: true,
	})
	if !errors.Is(err, store.ErrTaxRuleNameTaken) {
		t.Fatalf("duplicate name error = %v, want ErrTaxRuleNameTaken", err)
	}

	if _, err := queries.GetTaxRuleByID(ctx, newID(t)); !errors.Is(err, store.ErrTaxRuleNotFound) {
		t.Fatalf("unknown tax rule error = %v, want ErrTaxRuleNotFound", err)
	}
}
