package domain

import "strconv"

// Platform is the kind of client a setting value is for.
type Platform string

// The platforms of ms_settings.platform. PlatformAll is the value every client
// reads unless one of its own is saved.
const (
	PlatformAll     Platform = "all"
	PlatformWeb     Platform = "web"
	PlatformAndroid Platform = "android"
	PlatformIOS     Platform = "ios"
)

// SettingValueType says how the text in ms_settings.setting_value is read.
type SettingValueType string

// The types of ms_settings.setting_value_type.
const (
	SettingTypeInteger SettingValueType = "integer"
	SettingTypeDecimal SettingValueType = "decimal"
	SettingTypeBoolean SettingValueType = "boolean"
	SettingTypeText    SettingValueType = "text"
)

// SettingDefinition is one setting the system knows (ADR-0011). The database
// stores the value as text with its type, which is written from this definition;
// the default and the limits live here only, and a name without a definition is
// refused.
type SettingDefinition struct {
	Group   string
	Name    string
	Type    SettingValueType
	Default string
	// Min and Max bound an integer setting.
	Min int
	Max int
}

// SettingGroupGeneral is the group of "Pengaturan > Umum".
const SettingGroupGeneral = "general"

// MaxExpiryMonths bounds the two minimum distances to the expiry date.
const MaxExpiryMonths = 120

// "Peringatan Kadaluarsa". Stock past its expiry date is always refused; these
// only decide what happens to stock that expires within so many months: with the
// block on it is refused, with it off it is accepted with a warning.
var (
	SettingBlockReceiptNearExpiry = SettingDefinition{
		Group: SettingGroupGeneral, Name: "block_receipt_near_expiry", Type: SettingTypeBoolean, Default: "false",
	}
	SettingReceiptMinExpiryMonths = SettingDefinition{
		Group: SettingGroupGeneral, Name: "receipt_min_expiry_months", Type: SettingTypeInteger, Default: "3", Max: MaxExpiryMonths,
	}
	SettingBlockSaleNearExpiry = SettingDefinition{
		Group: SettingGroupGeneral, Name: "block_sale_near_expiry", Type: SettingTypeBoolean, Default: "false",
	}
	SettingSaleMinExpiryMonths = SettingDefinition{
		Group: SettingGroupGeneral, Name: "sale_min_expiry_months", Type: SettingTypeInteger, Default: "3", Max: MaxExpiryMonths,
	}
)

// SettingDefaultTaxRuleID is the tax rule chosen in the form of a new product;
// not set means the form starts without one.
var SettingDefaultTaxRuleID = SettingDefinition{
	Group: SettingGroupGeneral, Name: "default_tax_rule_id", Type: SettingTypeText,
}

// Int reads an integer setting and checks its limits.
func (d SettingDefinition) Int(value string) (int, error) {
	number, err := strconv.Atoi(value)
	if err != nil || number < d.Min || number > d.Max {
		return 0, ErrValidation(d.Name, "must be a whole number from "+strconv.Itoa(d.Min)+" to "+strconv.Itoa(d.Max))
	}
	return number, nil
}

// Bool reads a boolean setting, stored as "true" or "false".
func (d SettingDefinition) Bool(value string) (bool, error) {
	switch value {
	case "true":
		return true, nil
	case "false":
		return false, nil
	}
	return false, ErrValidation(d.Name, "must be true or false")
}
