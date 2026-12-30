//go:build integration

package app_test

import (
	"context"
	"testing"
)

func TestGetGeneralSettings_IgnoresAStoredValueTheDefinitionRefuses(t *testing.T) {
	ctx := context.Background()
	service, pool, actor := newService(t)
	if _, err := pool.Exec(ctx,
		`INSERT INTO ms_settings (id, company_id, setting_group, setting_name, setting_value, setting_value_type)
		 VALUES (gen_random_uuid(), $1, 'general', 'sale_min_expiry_months', 'abc', 'integer')`,
		actor.CompanyID); err != nil {
		t.Fatalf("insert: %v", err)
	}
	got, err := service.GetGeneralSettings(ctx, actor.CompanyID)
	if err != nil || got.SaleMinExpiryMonths != 3 {
		t.Fatalf("got %+v, %v; want the default", got, err)
	}
}
