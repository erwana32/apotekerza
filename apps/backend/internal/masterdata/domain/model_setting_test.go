package domain

import "testing"

func TestSettingDefinition_DefaultsAreValid(t *testing.T) {
	for _, d := range []SettingDefinition{SettingBlockReceiptNearExpiry, SettingBlockSaleNearExpiry} {
		if value, err := d.Bool(d.Default); err != nil || value || d.Type != SettingTypeBoolean {
			t.Errorf("%s default = %v, %v; want off", d.Name, value, err)
		}
	}
	for _, d := range []SettingDefinition{SettingReceiptMinExpiryMonths, SettingSaleMinExpiryMonths} {
		if value, err := d.Int(d.Default); err != nil || value != 3 || d.Type != SettingTypeInteger {
			t.Errorf("%s default = %d, %v; want 3", d.Name, value, err)
		}
	}
}

func TestSettingDefinition_RefusesValuesOutsideItsTypeOrLimits(t *testing.T) {
	for _, value := range []string{"0", "12", "120"} {
		if _, err := SettingSaleMinExpiryMonths.Int(value); err != nil {
			t.Errorf("Int(%q): %v", value, err)
		}
	}
	for _, value := range []string{"", "-1", "121", "1.5", "abc"} {
		if _, err := SettingSaleMinExpiryMonths.Int(value); err == nil {
			t.Errorf("Int(%q) accepted", value)
		}
	}
	for _, value := range []string{"", "1", "TRUE", "yes"} {
		if _, err := SettingBlockSaleNearExpiry.Bool(value); err == nil {
			t.Errorf("Bool(%q) accepted", value)
		}
	}
}
