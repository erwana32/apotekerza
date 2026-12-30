package domain_test

import (
	"strings"
	"testing"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
)

func TestValidateWarehouse(t *testing.T) {
	head := "Budi Santoso"
	tests := []struct {
		name      string
		warehouse domain.Warehouse
		wantCode  string
		wantField string
	}{
		{
			name:      "a plain warehouse",
			warehouse: domain.Warehouse{MasterRecord: domain.MasterRecord{Name: "Gudang Utama"}},
		},
		{
			name: "with a head",
			warehouse: domain.Warehouse{
				MasterRecord: domain.MasterRecord{Name: "Gudang Utama"},
				HeadName:     &head,
			},
		},
		{
			name: "a blank name",
			warehouse: domain.Warehouse{
				MasterRecord: domain.MasterRecord{Name: "   "},
			},
			wantCode:  "VALIDATION_FAILED",
			wantField: "name",
		},
		{
			name: "an untrimmed head",
			warehouse: domain.Warehouse{
				MasterRecord: domain.MasterRecord{Name: "Gudang Utama"},
				HeadName:     strPtr(" Budi"),
			},
			wantCode:  "VALIDATION_FAILED",
			wantField: "headName",
		},
		{
			name: "a head of 81 characters",
			warehouse: domain.Warehouse{
				MasterRecord: domain.MasterRecord{Name: "Gudang Utama"},
				HeadName:     strPtr(strings.Repeat("a", 81)),
			},
			wantCode:  "VALIDATION_FAILED",
			wantField: "headName",
		},
		{
			name: "the default may not be deactivated",
			warehouse: domain.Warehouse{
				MasterRecord: domain.MasterRecord{Name: "Gudang Utama", IsActive: false},
				IsDefault:    true,
			},
			wantCode: "DEFAULT_WAREHOUSE_REQUIRED",
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := domain.ValidateWarehouse(tt.warehouse)
			if tt.wantCode == "" {
				if err != nil {
					t.Fatalf("ValidateWarehouse = %v, want no error", err)
				}
				return
			}
			requireCode(t, err, tt.wantCode)
			if tt.wantField != "" {
				requireField(t, err, tt.wantField)
			}
		})
	}
}

func TestNormalizeHeadName(t *testing.T) {
	if got := domain.NormalizeHeadName(nil); got != nil {
		t.Fatalf("normalized nil = %v, want nil", got)
	}
	if got := domain.NormalizeHeadName(strPtr("   ")); got != nil {
		t.Fatalf("normalized blank = %v, want nil (an empty head is not stored)", got)
	}
	got := domain.NormalizeHeadName(strPtr("  Budi Santoso  "))
	if got == nil || *got != "Budi Santoso" {
		t.Fatalf("normalized = %v, want Budi Santoso", got)
	}
}

func strPtr(value string) *string {
	return &value
}
