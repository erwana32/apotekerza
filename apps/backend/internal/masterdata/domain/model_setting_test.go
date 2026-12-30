package domain

import "testing"

func TestSettingNearExpiryDays_ParsesWithinItsLimits(t *testing.T) {
	if SettingNearExpiryDays.Type != SettingTypeInteger {
		t.Fatalf("type = %q, want integer", SettingNearExpiryDays.Type)
	}
	for value, want := range map[string]int{"1": 1, "90": 90, " 30 ": 30, "3650": 3650} {
		got, err := SettingNearExpiryDays.Parse(value)
		if err != nil || got != want {
			t.Errorf("Parse(%q) = %d, %v; want %d", value, got, err, want)
		}
	}
	for _, value := range []string{"", "0", "-1", "3651", "90,5", "abc"} {
		if _, err := SettingNearExpiryDays.Parse(value); err == nil {
			t.Errorf("Parse(%q) accepted", value)
		}
	}
}
