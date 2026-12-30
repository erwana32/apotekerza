package domain

import (
	"strings"
	"unicode/utf8"
)

// maxHeadNameLength is the longest optional kepala gudang name; the migration
// repeats it as a CHECK on ms_warehouses.head_name.
const maxHeadNameLength = 80

// Warehouse is an entry of the warehouse master (Gudang): a name, an optional
// head (kepala gudang), an active flag, and a default flag. Every company has
// exactly one default; the flag is read-only in the API and changed only in
// application code or a migration (decided 2026-12-02, revised 2026-12-05).
// A warehouse is deactivated, never deleted.
type Warehouse struct {
	MasterRecord
	HeadName  *string
	IsDefault bool
}

// ValidateWarehouse enforces the name and head rules. The default must stay
// active: the database also enforces it with ms_warehouses_default_active.
func ValidateWarehouse(w Warehouse) error {
	if err := ValidateMasterName(w.Name); err != nil {
		return err
	}
	if err := ValidateHeadName(w.HeadName); err != nil {
		return err
	}
	if w.IsDefault && !w.IsActive {
		return ErrDefaultWarehouseRequired
	}
	return nil
}

// NormalizeHeadName trims the optional head and stores an empty value as NULL.
func NormalizeHeadName(value *string) *string {
	if value == nil {
		return nil
	}
	trimmed := strings.TrimSpace(*value)
	if trimmed == "" {
		return nil
	}
	return &trimmed
}

// ValidateHeadName enforces the optional warehouse head rule: trimmed and at
// most 80 characters. An empty value is allowed and stored as NULL.
func ValidateHeadName(value *string) error {
	if value == nil {
		return nil
	}
	if *value != strings.TrimSpace(*value) {
		return ErrValidation("headName", "must not have leading or trailing spaces")
	}
	if utf8.RuneCountInString(*value) > maxHeadNameLength {
		return ErrValidation("headName", "must be at most 80 characters")
	}
	return nil
}
