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
		{"no phone", func(c *domain.Contact) { c.Phone = nil }, ""},
		{"phone with 10 digits", func(c *domain.Contact) { c.Phone = ptr("0812345678") }, ""},
		{"phone with 13 digits", func(c *domain.Contact) { c.Phone = ptr("0812345678901") }, ""},
		{"phone with 9 digits", func(c *domain.Contact) { c.Phone = ptr("081234567") }, "phone"},
		{"phone with 14 digits", func(c *domain.Contact) { c.Phone = ptr("08123456789012") }, "phone"},
		{"phone not starting with 08", func(c *domain.Contact) { c.Phone = ptr("0712345678") }, "phone"},
		{"phone with a plus sign", func(c *domain.Contact) { c.Phone = ptr("+628123456789") }, "phone"},
		{"phone with a space", func(c *domain.Contact) { c.Phone = ptr("0812 3456 7890") }, "phone"},
		{"phone with a letter", func(c *domain.Contact) { c.Phone = ptr("08123abc789") }, "phone"},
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
