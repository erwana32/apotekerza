//go:build integration

package store_test

import (
	"context"
	"strings"
	"testing"

	"github.com/erwana32/apotekerza/internal/masterdata/store"
	"github.com/erwana32/apotekerza/internal/masterdata/store/gen"
	"github.com/erwana32/apotekerza/internal/platform/ids"
)

func TestSettings_OneValuePerNameAndPlatform(t *testing.T) {
	ctx := context.Background()
	queries := store.New(newMigratedPool(t))
	company := ids.DefaultCompanyID

	save := func(name, value, platform string) (gen.MsSetting, error) {
		return queries.UpsertSetting(ctx, gen.UpsertSettingParams{
			ID: newID(t), CompanyID: company, SettingGroup: "general",
			SettingName: name, SettingValue: value, SettingValueType: "integer", Platform: platform,
		})
	}
	list := func(platform string) []gen.ListSettingsRow {
		rows, err := queries.ListSettings(ctx, gen.ListSettingsParams{
			CompanyID: company, SettingGroup: "general", Platform: platform,
		})
		if err != nil {
			t.Fatalf("list %s: %v", platform, err)
		}
		return rows
	}

	first, err := save("near_expiry_days", "60", "all")
	if err != nil {
		t.Fatalf("first save: %v", err)
	}
	second, err := save("near_expiry_days", "45", "all")
	if err != nil || second.ID != first.ID || second.SettingValue != "45" {
		t.Fatalf("second save = %+v, %v; want the same row with 45", second, err)
	}
	if _, err := queries.UpsertSetting(ctx, gen.UpsertSettingParams{
		ID: newID(t), CompanyID: company, SettingGroup: "general",
		SettingName: "other", SettingValue: "1", SettingValueType: "number", Platform: "all",
	}); err == nil || !strings.Contains(err.Error(), "ms_settings_setting_value_type_valid") {
		t.Errorf("unknown value type: error = %v, want the check", err)
	}
	if _, err := save("near_expiry_days", "30", "android"); err != nil {
		t.Fatalf("android save: %v", err)
	}
	if got := len(list("web")); got != 1 {
		t.Errorf("web sees %d rows, want only the 'all' row", got)
	}
	if got := len(list("android")); got != 2 {
		t.Errorf("android sees %d rows, want 'all' and its own", got)
	}

	for name, c := range map[string]struct{ setting, platform, constraint string }{
		"bad name":         {"Near Expiry", "all", "ms_settings_setting_name_format"},
		"unknown platform": {"near_expiry_days", "desktop", "ms_settings_platform_valid"},
	} {
		_, err := save(c.setting, "1", c.platform)
		if err == nil || !strings.Contains(err.Error(), c.constraint) {
			t.Errorf("%s: error = %v, want %s", name, err, c.constraint)
		}
	}

	if err := queries.DeleteSetting(ctx, gen.DeleteSettingParams{
		CompanyID: company, SettingGroup: "general", SettingName: "near_expiry_days", Platform: "all",
	}); err != nil {
		t.Fatalf("delete: %v", err)
	}
	if got := len(list("web")); got != 0 {
		t.Errorf("after delete web sees %d rows, want none", got)
	}
}
