package domain

// Unit is an entry of the unit master (Satuan): a name and an active flag. A
// product's unit rows refer to it by id and keep the conversion factor and the
// selling price themselves. It is deactivated, never deleted.
type Unit struct {
	MasterRecord
}

// ValidateUnit enforces the name rule.
func ValidateUnit(u Unit) error {
	return ValidateMasterName(u.Name)
}
