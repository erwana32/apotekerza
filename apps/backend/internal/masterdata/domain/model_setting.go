package domain

import (
	"strconv"
	"strings"
)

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
	Default int
	Min     int
	Max     int
}

// SettingGroupGeneral is the group of "Pengaturan > Umum".
const SettingGroupGeneral = "general"

// SettingNearExpiryDays is from how many days before its expiry date stock counts
// as near expiry.
var SettingNearExpiryDays = SettingDefinition{
	Group: SettingGroupGeneral, Name: "near_expiry_days", Type: SettingTypeInteger, Default: 90, Min: 1, Max: 3650,
}

// Parse reads a stored or submitted value and checks its limits. Only integer
// settings exist so far; the first setting of another type adds its parsing.
func (d SettingDefinition) Parse(value string) (int, error) {
	number, err := strconv.Atoi(strings.TrimSpace(value))
	if err != nil {
		return 0, ErrValidation(d.Name, "must be a whole number")
	}
	if number < d.Min || number > d.Max {
		return 0, ErrValidation(d.Name, "must be between "+strconv.Itoa(d.Min)+" and "+strconv.Itoa(d.Max))
	}
	return number, nil
}
