package domain_test

import (
	"strings"
	"testing"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
)

func TestValidateRack_UsesTheSmallMasterNameRule(t *testing.T) {
	tests := []struct {
		name     string
		value    string
		wantCode string
	}{
		{"plain name", "Rak 1", ""},
		{"exactly 60 characters", strings.Repeat("a", 60), ""},
		{"61 characters", strings.Repeat("a", 61), "VALIDATION_FAILED"},
		{"empty", "", "VALIDATION_FAILED"},
		{"only spaces", "   ", "VALIDATION_FAILED"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := domain.ValidateRack(domain.Rack{MasterRecord: domain.MasterRecord{Name: tt.value}})
			if tt.wantCode == "" {
				if err != nil {
					t.Fatalf("ValidateRack(%q) = %v, want no error", tt.value, err)
				}
				return
			}
			requireCode(t, err, tt.wantCode)
			requireField(t, err, "name")
		})
	}
}
