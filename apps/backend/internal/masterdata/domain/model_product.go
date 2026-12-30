package domain

import (
	"sort"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/platform/money"
)

// ProductType is the kind of item. The set matches the CHECK in the product
// migration; `service` (Jasa) is deferred.
type ProductType string

const (
	ProductTypeDrug          ProductType = "drug"
	ProductTypeMedicalDevice ProductType = "medical_device"
	ProductTypeGeneralGoods  ProductType = "general_goods"
)

// IsValid reports whether t is one of the closed set.
func (t ProductType) IsValid() bool {
	switch t {
	case ProductTypeDrug, ProductTypeMedicalDevice, ProductTypeGeneralGoods:
		return true
	default:
		return false
	}
}

// DrugClass is the Indonesian "golongan obat". It decides the SP type and
// whether a prescription is required. Needs APJ confirmation.
type DrugClass string

const (
	DrugClassOTC          DrugClass = "otc"
	DrugClassLimitedOTC   DrugClass = "limited_otc"
	DrugClassPrescription DrugClass = "prescription"
	DrugClassOOT          DrugClass = "oot"
	DrugClassPsychotropic DrugClass = "psychotropic"
	DrugClassNarcotic     DrugClass = "narcotic"
	DrugClassPrecursor    DrugClass = "precursor"
)

// IsValid reports whether c is one of the closed set.
func (c DrugClass) IsValid() bool {
	switch c {
	case DrugClassOTC, DrugClassLimitedOTC, DrugClassPrescription,
		DrugClassOOT, DrugClassPsychotropic, DrugClassNarcotic, DrugClassPrecursor:
		return true
	default:
		return false
	}
}

// RequiresPrescription reports whether the class always needs a prescription.
// These are the controlled classes; the rest may still need one, decided per
// product.
func (c DrugClass) RequiresPrescription() bool {
	switch c {
	case DrugClassPrescription, DrugClassOOT, DrugClassPsychotropic,
		DrugClassNarcotic, DrugClassPrecursor:
		return true
	default:
		return false
	}
}

// ProductUnit is one row of ms_product_units: a selling unit of a
// product and how many smallest units it contains. The smallest unit has
// ConversionFactor 1 and exactly one row per product may have it. UnitID is the
// entry of the unit master (ms_units); Name is that entry's current name, read
// by a join and never stored on the row.
type ProductUnit struct {
	ID               uuid.UUID
	ProductID        uuid.UUID
	UnitID           uuid.UUID
	Name             string
	ConversionFactor int
	SellingPrice     money.Money
}

// SmallestQuantity converts a quantity expressed in this unit to the product's
// smallest unit, e.g. 2 strips of 10 tablets is 20 tablets. The product unit is
// validated before it is used (ValidateUnits), so the factor is at least 1.
func (u ProductUnit) SmallestQuantity(quantity money.Quantity) money.Quantity {
	return quantity.MultipliedBy(u.ConversionFactor)
}

// UnitQuantity converts a quantity of smallest units into this unit, rounded to
// the quantity scale, e.g. 25 tablets is 2.5 strips when a strip is 10 tablets.
func (u ProductUnit) UnitQuantity(quantity money.Quantity) money.Quantity {
	return quantity.DividedBy(u.ConversionFactor)
}

// Product is the product master. Stock, cost, and HET are per smallest unit.
// It is deactivated through IsSold false, never deleted.
type Product struct {
	ID uuid.UUID
	// Code is the SKU. NormalizeProductCode trims and uppercases it before it is
	// stored, so the plain unique index behaves case-insensitively.
	Code                 string
	Name                 string
	Manufacturer         *string
	ProductType          ProductType
	DrugClass            *DrugClass
	RequiresPrescription bool
	TracksBatch          bool
	Barcode              *string
	TaxRuleID            *uuid.UUID
	ReferenceCost        money.Money
	HET                  *money.Money
	MinStock             *money.Quantity
	MaxStock             *money.Quantity
	BuyPeriodDays        int
	ActiveIngredient     *string
	DosageForm           *string
	Categories           []CategoryRef
	// Rack is the product's rack (id and current name), or nil for none. Writes
	// carry a rackId; the id and name are resolved from the rack master.
	Rack               *RackRef
	IsSold             bool
	RegistrationNumber *string
	Indication         *string
	Notes              *string
	Units              []ProductUnit
	CreatedAt          time.Time
	CreatedBy          *UserRef
	UpdatedAt          time.Time
	UpdatedBy          *UserRef
}

// NormalizeProductCode trims and uppercases a SKU. The service writes the
// normalized value, which is what makes the unique index case-insensitive.
func NormalizeProductCode(code string) string {
	return strings.ToUpper(strings.TrimSpace(code))
}

// EffectiveBuyPeriodDays returns the purchase period to use. Stored 0 means the
// default of 30 days, so a new product always has a usable value.
func EffectiveBuyPeriodDays(days int) int {
	if days <= 0 {
		return defaultBuyPeriodDays
	}
	return days
}

const defaultBuyPeriodDays = 30

// maxBuyPeriodDays is the largest value the integer column accepts; a larger
// number would overflow when the service converts it for the database.
const maxBuyPeriodDays = 1<<31 - 1

// ValidateProduct enforces the rules of the product master that do not need the
// database. The migration repeats the ones a CHECK can express, so a direct SQL
// write cannot break them either.
func ValidateProduct(p Product) error {
	if strings.TrimSpace(p.Code) == "" {
		return ErrValidation("code", "must not be blank")
	}
	if strings.TrimSpace(p.Name) == "" {
		return ErrValidation("name", "must not be blank")
	}
	if !p.ProductType.IsValid() {
		return ErrValidation("productType", "must be drug, medical_device, or general_goods")
	}
	if err := ValidateProductTypeAndClass(p.ProductType, p.DrugClass); err != nil {
		return err
	}
	if p.DrugClass != nil && p.DrugClass.RequiresPrescription() && !p.RequiresPrescription {
		return ErrValidation("requiresPrescription", "is required for a controlled drug class")
	}
	if p.HET != nil {
		if p.ProductType != ProductTypeDrug && p.ProductType != ProductTypeMedicalDevice {
			return ErrValidation("hetAmount", "is only allowed for a drug or a medical device")
		}
		if p.HET.IsNegative() {
			return ErrValidation("hetAmount", "must not be negative")
		}
	}
	if p.ReferenceCost.IsNegative() {
		return ErrValidation("referenceCostAmount", "must not be negative")
	}
	if err := validateStockRange(p.MinStock, p.MaxStock); err != nil {
		return err
	}
	if p.BuyPeriodDays < 0 {
		return ErrValidation("buyPeriodDays", "must not be negative")
	}
	if p.BuyPeriodDays > maxBuyPeriodDays {
		return ErrValidation("buyPeriodDays", "is too large")
	}
	if err := ValidateUnits(p.Units); err != nil {
		return err
	}
	return CheckUnitPricesWithinHET(p.HET, p.Units)
}

// ValidateProductTypeAndClass enforces that a drug has a drug class and a
// medical device or general good has none.
func ValidateProductTypeAndClass(productType ProductType, class *DrugClass) error {
	if productType == ProductTypeDrug {
		if class == nil {
			return ErrValidation("drugClass", "is required for a drug")
		}
		if !class.IsValid() {
			return ErrValidation("drugClass", "is not a known drug class")
		}
		return nil
	}
	if class != nil {
		return ErrValidation("drugClass", "is only allowed for a drug")
	}
	return nil
}

// ValidateUnits enforces the shape of a product's unit set: exactly one smallest
// unit (factor 1), whole factors that strictly increase with the unit size, and
// each unit of the master used once per product. A failing unit is reported as
// details.unitId, because the name is not known before the database is read.
func ValidateUnits(units []ProductUnit) error {
	if len(units) == 0 {
		return ErrSmallestUnitRequired
	}
	smallest := 0
	seen := make(map[uuid.UUID]bool, len(units))
	for _, unit := range units {
		if unit.UnitID == uuid.Nil {
			return ErrValidation("unitId", "must not be empty")
		}
		if seen[unit.UnitID] {
			return ErrUnitNameDuplicate.WithDetail("unitId", unit.UnitID.String())
		}
		seen[unit.UnitID] = true
		if unit.ConversionFactor < 1 {
			return ErrUnitFactorInvalid.WithDetail("unitId", unit.UnitID.String())
		}
		if unit.SellingPrice.IsNegative() {
			return ErrValidation("sellingPriceAmount", "must not be negative")
		}
		if unit.ConversionFactor == 1 {
			smallest++
		}
	}
	if smallest == 0 {
		return ErrSmallestUnitRequired
	}
	if smallest > 1 {
		return ErrDuplicateSmallestUnit
	}

	ordered := make([]ProductUnit, len(units))
	copy(ordered, units)
	// A stable sort keeps the input order for equal factors, so the reported
	// offending unit is deterministic.
	sort.SliceStable(ordered, func(i, j int) bool {
		return ordered[i].ConversionFactor < ordered[j].ConversionFactor
	})
	for i := 1; i < len(ordered); i++ {
		if ordered[i].ConversionFactor <= ordered[i-1].ConversionFactor {
			return ErrUnitFactorInvalid.WithDetail("unitId", ordered[i].UnitID.String())
		}
	}
	return nil
}

// CheckUnitPricesWithinHET returns ErrPriceExceedsHET when a unit sells above
// HET times its conversion factor, so the limit applies to every unit and not
// only the smallest one. A product without HET has no limit here.
func CheckUnitPricesWithinHET(het *money.Money, units []ProductUnit) error {
	if het == nil {
		return nil
	}
	for _, unit := range units {
		limit := het.MultipliedBy(unit.ConversionFactor)
		if unit.SellingPrice.GreaterThan(limit.Decimal) {
			return ErrPriceExceedsHET.WithDetail("unitId", unit.UnitID.String())
		}
	}
	return nil
}

// SmallestUnitChanged reports whether a proposed unit set changes or removes the
// existing smallest unit. The service uses it to refuse the change once the
// product has stock movements, because stock and cost are kept in that unit.
func SmallestUnitChanged(current, proposed []ProductUnit) bool {
	existing, ok := smallestUnit(current)
	if !ok {
		return false
	}
	next, ok := smallestUnit(proposed)
	if !ok {
		return true
	}
	if existing.ID != uuid.Nil && next.ID != uuid.Nil && existing.ID != next.ID {
		return true
	}
	return existing.UnitID != next.UnitID
}

// smallestUnit returns the unit with conversion factor 1.
func smallestUnit(units []ProductUnit) (ProductUnit, bool) {
	for _, unit := range units {
		if unit.ConversionFactor == 1 {
			return unit, true
		}
	}
	return ProductUnit{}, false
}

// validateStockRange enforces non-negative min/max and max >= min when both are
// set. Both are in the smallest unit.
func validateStockRange(minStock, maxStock *money.Quantity) error {
	if minStock != nil && minStock.IsNegative() {
		return ErrValidation("minStock", "must not be negative")
	}
	if maxStock != nil && maxStock.IsNegative() {
		return ErrValidation("maxStock", "must not be negative")
	}
	if minStock != nil && maxStock != nil && maxStock.LessThan(minStock.Decimal) {
		return ErrValidation("maxStock", "must be greater than or equal to minStock")
	}
	return nil
}
