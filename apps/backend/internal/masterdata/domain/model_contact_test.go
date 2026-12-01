package domain_test

import (
	"testing"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
)

func TestValidateContact(t *testing.T) {
	valid := domain.Contact{ID: uuid.New(), Name: "PBF Contoh", IsSupplier: true, IsPBF: true, IsActive: true}

	tests := []struct {
		name      string
		mutate    func(*domain.Contact)
		wantField string
	}{
		{"supplier and PBF", func(*domain.Contact) {}, ""},
		{"customer only", func(c *domain.Contact) {
			c.IsSupplier = false
			c.IsPBF = false
			c.IsCustomer = true
		}, ""},
		{"supplier and customer", func(c *domain.Contact) { c.IsCustomer = true }, ""},
		{"no role", func(c *domain.Contact) { c.IsSupplier = false; c.IsPBF = false }, "role"},
		{"PBF without supplier", func(c *domain.Contact) {
			c.IsSupplier = false
			c.IsCustomer = true
		}, "isPbf"},
		{"blank name", func(c *domain.Contact) { c.Name = "  " }, "name"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			contact := valid
			tt.mutate(&contact)
			err := domain.ValidateContact(contact)
			if tt.wantField == "" {
				if err != nil {
					t.Fatalf("ValidateContact = %v, want no error", err)
				}
				return
			}
			requireField(t, err, tt.wantField)
		})
	}
}
