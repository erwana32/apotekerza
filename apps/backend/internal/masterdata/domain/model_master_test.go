package domain_test

import (
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
)

func TestValidateMasterName(t *testing.T) {
	tests := []struct {
		name     string
		value    string
		wantCode string
	}{
		{"plain name", "Obat Bebas", ""},
		{"one character", "A", ""},
		{"exactly 60 characters", strings.Repeat("a", 60), ""},
		{"61 characters", strings.Repeat("a", 61), "VALIDATION_FAILED"},
		{"60 multi-byte characters", strings.Repeat("é", 60), ""},
		{"empty", "", "VALIDATION_FAILED"},
		{"only spaces", "   ", "VALIDATION_FAILED"},
		{"leading space", " Strip", "VALIDATION_FAILED"},
		{"trailing space", "Strip ", "VALIDATION_FAILED"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := domain.ValidateMasterName(tt.value)
			if tt.wantCode == "" {
				if err != nil {
					t.Fatalf("ValidateMasterName(%q) = %v, want no error", tt.value, err)
				}
				return
			}
			requireCode(t, err, tt.wantCode)
			requireField(t, err, "name")
		})
	}
}

func TestNormalizeMasterName_Trims(t *testing.T) {
	if got := domain.NormalizeMasterName("  Flu & Batuk \t"); got != "Flu & Batuk" {
		t.Fatalf("normalized = %q, want %q", got, "Flu & Batuk")
	}
	if err := domain.ValidateMasterName(domain.NormalizeMasterName("  Flu & Batuk ")); err != nil {
		t.Fatalf("a normalized name must validate: %v", err)
	}
}

func TestValidateCategoryIDs(t *testing.T) {
	a, b, c, d := uuid.New(), uuid.New(), uuid.New(), uuid.New()
	tests := []struct {
		name     string
		ids      []uuid.UUID
		wantCode string
	}{
		{"none", nil, ""},
		{"one", []uuid.UUID{a}, ""},
		{"exactly the limit of three", []uuid.UUID{a, b, c}, ""},
		{"one more than the limit", []uuid.UUID{a, b, c, d}, "PRODUCT_CATEGORY_LIMIT_EXCEEDED"},
		{"the same category twice", []uuid.UUID{a, a}, "VALIDATION_FAILED"},
		{"an empty id", []uuid.UUID{a, uuid.Nil}, "VALIDATION_FAILED"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := domain.ValidateCategoryIDs(tt.ids)
			if tt.wantCode == "" {
				if err != nil {
					t.Fatalf("ValidateCategoryIDs = %v, want no error", err)
				}
				return
			}
			requireCode(t, err, tt.wantCode)
		})
	}
	if domain.MaxCategoriesPerProduct != 3 {
		t.Fatalf("MaxCategoriesPerProduct = %d, want 3 (decided 2026-12-03)", domain.MaxCategoriesPerProduct)
	}
}
