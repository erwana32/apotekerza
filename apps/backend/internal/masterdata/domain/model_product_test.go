package domain_test

import (
	"errors"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/platform/money"
)

// ptr returns a pointer to value, for the optional fields.
func ptr[T any](value T) *T { return &value }

// mustMoney parses a money amount or fails the test.
func mustMoney(t *testing.T, value string) money.Money {
	t.Helper()
	amount, err := money.NewMoney(value)
	if err != nil {
		t.Fatal(err)
	}
	return amount
}

// mustQuantity parses a quantity or fails the test.
func mustQuantity(t *testing.T, value string) money.Quantity {
	t.Helper()
	quantity, err := money.NewQuantity(value)
	if err != nil {
		t.Fatal(err)
	}
	return quantity
}

// requireCode asserts the stable API code of a domain error.
func requireCode(t *testing.T, err error, code string) {
	t.Helper()
	if err == nil {
		t.Fatalf("got no error, want code %s", code)
	}
	var domainErr *domain.Error
	if !errors.As(err, &domainErr) || domainErr.Code() != code {
		t.Fatalf("error = %v, want code %s", err, code)
	}
}

// requireField asserts which field a domain error names.
func requireField(t *testing.T, err error, field string) {
	t.Helper()
	if err == nil {
		t.Fatalf("got no error, want a validation error on %q", field)
	}
	var domainErr *domain.Error
	if !errors.As(err, &domainErr) {
		t.Fatalf("error = %v, want a *domain.Error", err)
	}
	if got := domainErr.Detail()["field"]; got != field {
		t.Fatalf("error field = %v, want %q", got, field)
	}
}

// unitID returns a stable id for a unit name, so a test builds a product's units
// from names and the same name is the same unit of the master.
func unitID(name string) uuid.UUID {
	return uuid.NewSHA1(uuid.NameSpaceOID, []byte(strings.ToLower(name)))
}

// requireDetail asserts a machine-readable detail on a domain error.
func requireDetail(t *testing.T, err error, key, want string) {
	t.Helper()
	var domainErr *domain.Error
	if !errors.As(err, &domainErr) {
		t.Fatalf("error = %v, want a *domain.Error", err)
	}
	if got := domainErr.Detail()[key]; got != want {
		t.Fatalf("error detail %s = %v, want %q", key, got, want)
	}
}

// productBuilder returns a valid product that each test mutates.
func productBuilder(t *testing.T) domain.Product {
	t.Helper()
	het := mustMoney(t, "1000.00")
	return domain.Product{
		ID:                   uuid.New(),
		Code:                 "OBT-0001",
		Name:                 "Obat Contoh",
		ProductType:          domain.ProductTypeDrug,
		DrugClass:            ptr(domain.DrugClassOTC),
		RequiresPrescription: false,
		TracksBatch:          true,
		ReferenceCost:        mustMoney(t, "500.00"),
		HET:                  &het,
		IsSold:               true,
		Units: []domain.ProductUnit{
			{ID: uuid.New(), UnitID: unitID("Tablet"), Name: "Tablet", ConversionFactor: 1, SellingPrice: mustMoney(t, "1000.00")},
			{ID: uuid.New(), UnitID: unitID("Strip"), Name: "Strip", ConversionFactor: 10, SellingPrice: mustMoney(t, "9500.00")},
		},
	}
}

func TestProductUnit_QuantityConversion(t *testing.T) {
	tablet := domain.ProductUnit{UnitID: unitID("Tablet"), Name: "Tablet", ConversionFactor: 1}
	strip := domain.ProductUnit{UnitID: unitID("Strip"), Name: "Strip", ConversionFactor: 10}
	box := domain.ProductUnit{UnitID: unitID("Box"), Name: "Box", ConversionFactor: 100}

	tests := []struct {
		name       string
		unit       domain.ProductUnit
		inUnit     string
		inSmallest string
	}{
		{"strips to tablets", strip, "2", "20"},
		{"boxes to tablets", box, "1", "100"},
		{"partial strip", strip, "2.5", "25"},
		{"smallest unit is unchanged", tablet, "7", "7"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			// Converting a quantity expressed in the unit up to the smallest unit...
			up := tt.unit.SmallestQuantity(mustQuantity(t, tt.inUnit))
			if got := up.StringFixed(money.QuantityScale); got != mustQuantity(t, tt.inSmallest).StringFixed(money.QuantityScale) {
				t.Fatalf("%s %s in the smallest unit = %s, want %s", tt.inUnit, tt.unit.Name, got, tt.inSmallest)
			}
			// ...and back down returns the quantity in that unit again.
			down := tt.unit.UnitQuantity(up)
			if got := down.StringFixed(money.QuantityScale); got != mustQuantity(t, tt.inUnit).StringFixed(money.QuantityScale) {
				t.Fatalf("%s smallest units in %s = %s, want %s", tt.inSmallest, tt.unit.Name, got, tt.inUnit)
			}
		})
	}
}

func TestNormalizeProductCode_MakesTheStoredCodeCaseInsensitive(t *testing.T) {
	if got := domain.NormalizeProductCode(" obt-0001 "); got != "OBT-0001" {
		t.Fatalf("normalized code = %q, want OBT-0001", got)
	}
	// The unique index sees one value for the same SKU typed in any case, which
	// is what makes the SKU unique case-insensitively.
	if domain.NormalizeProductCode("obt-0001") != domain.NormalizeProductCode("OBT-0001") {
		t.Fatal("the same SKU in different cases must normalize to one value")
	}
}

func TestValidateUnits(t *testing.T) {
	price := mustMoney(t, "1000.00")
	unit := func(name string, factor int) domain.ProductUnit {
		return domain.ProductUnit{ID: uuid.New(), UnitID: unitID(name), Name: name, ConversionFactor: factor, SellingPrice: price}
	}

	tests := []struct {
		name      string
		units     []domain.ProductUnit
		wantCode  string
		wantField string
		wantUnit  string
	}{
		{
			name:  "tablet strip box",
			units: []domain.ProductUnit{unit("Tablet", 1), unit("Strip", 10), unit("Box", 100)},
		},
		{
			name:  "unsorted units are accepted",
			units: []domain.ProductUnit{unit("Box", 100), unit("Tablet", 1), unit("Strip", 10)},
		},
		{
			name:     "no units",
			units:    nil,
			wantCode: "SMALLEST_UNIT_REQUIRED",
		},
		{
			name:     "no smallest unit",
			units:    []domain.ProductUnit{unit("Strip", 10), unit("Box", 100)},
			wantCode: "SMALLEST_UNIT_REQUIRED",
		},
		{
			name:     "two smallest units",
			units:    []domain.ProductUnit{unit("Tablet", 1), unit("Kapsul", 1)},
			wantCode: "DUPLICATE_SMALLEST_UNIT",
		},
		{
			name:     "same unit used twice (another spelling is the same unit)",
			units:    []domain.ProductUnit{unit("Tablet", 1), unit("tablet", 10)},
			wantCode: "UNIT_NAME_DUPLICATE",
			wantUnit: "tablet",
		},
		{
			name:     "tier factor below two",
			units:    []domain.ProductUnit{unit("Tablet", 1), unit("Strip", 0)},
			wantCode: "UNIT_FACTOR_INVALID",
			wantUnit: "Strip",
		},
		{
			name:     "two tiers with the same factor",
			units:    []domain.ProductUnit{unit("Tablet", 1), unit("Strip", 5), unit("Dus", 5)},
			wantCode: "UNIT_FACTOR_INVALID",
			wantUnit: "Dus",
		},
		{
			name:      "unit without an id",
			units:     []domain.ProductUnit{unit("Tablet", 1), {ID: uuid.New(), ConversionFactor: 10, SellingPrice: price}},
			wantCode:  "VALIDATION_FAILED",
			wantField: "unitId",
		},
		{
			name: "negative price",
			units: []domain.ProductUnit{
				{ID: uuid.New(), UnitID: unitID("Tablet"), Name: "Tablet", ConversionFactor: 1, SellingPrice: mustMoney(t, "-1.00")},
			},
			wantCode:  "VALIDATION_FAILED",
			wantField: "sellingPriceAmount",
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := domain.ValidateUnits(tt.units)
			if tt.wantCode == "" {
				if err != nil {
					t.Fatalf("ValidateUnits = %v, want no error", err)
				}
				return
			}
			requireCode(t, err, tt.wantCode)
			if tt.wantField != "" {
				requireField(t, err, tt.wantField)
			}
			if tt.wantUnit != "" {
				requireDetail(t, err, "unitId", unitID(tt.wantUnit).String())
			}
		})
	}
}

func TestCheckUnitPricesWithinHET(t *testing.T) {
	het := mustMoney(t, "1000.00")
	unit := func(name string, factor int, price string) domain.ProductUnit {
		return domain.ProductUnit{UnitID: unitID(name), Name: name, ConversionFactor: factor, SellingPrice: mustMoney(t, price)}
	}

	tests := []struct {
		name     string
		het      *money.Money
		units    []domain.ProductUnit
		wantCode string
		wantUnit string
	}{
		{
			name: "every unit at its own limit",
			het:  &het,
			units: []domain.ProductUnit{
				unit("Tablet", 1, "1000.00"),
				unit("Strip", 10, "10000.00"),
				unit("Box", 100, "100000.00"),
			},
		},
		{
			name:     "smallest unit above HET",
			het:      &het,
			units:    []domain.ProductUnit{unit("Tablet", 1, "1000.01")},
			wantCode: "PRICE_EXCEEDS_HET",
			wantUnit: "Tablet",
		},
		{
			name:     "tier above HET times its factor",
			het:      &het,
			units:    []domain.ProductUnit{unit("Tablet", 1, "900.00"), unit("Strip", 10, "10000.01")},
			wantCode: "PRICE_EXCEEDS_HET",
			wantUnit: "Strip",
		},
		{
			name:  "without HET there is no limit",
			het:   nil,
			units: []domain.ProductUnit{unit("Tablet", 1, "999999.00")},
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := domain.CheckUnitPricesWithinHET(tt.het, tt.units)
			if tt.wantCode == "" {
				if err != nil {
					t.Fatalf("CheckUnitPricesWithinHET = %v, want no error", err)
				}
				return
			}
			requireCode(t, err, tt.wantCode)
			requireDetail(t, err, "unitId", unitID(tt.wantUnit).String())
		})
	}
}

func TestSmallestUnitChanged(t *testing.T) {
	tablet := domain.ProductUnit{ID: uuid.New(), UnitID: unitID("Tablet"), Name: "Tablet", ConversionFactor: 1}
	strip := domain.ProductUnit{ID: uuid.New(), UnitID: unitID("Strip"), Name: "Strip", ConversionFactor: 10}
	box := domain.ProductUnit{ID: uuid.New(), UnitID: unitID("Box"), Name: "Box", ConversionFactor: 100}

	tests := []struct {
		name     string
		current  []domain.ProductUnit
		proposed []domain.ProductUnit
		want     bool
	}{
		{"same set", []domain.ProductUnit{tablet, strip}, []domain.ProductUnit{tablet, strip}, false},
		{"adding a tier", []domain.ProductUnit{tablet, strip}, []domain.ProductUnit{tablet, strip, box}, false},
		{"choosing another unit of the master as the smallest", []domain.ProductUnit{tablet, strip}, []domain.ProductUnit{{ID: tablet.ID, UnitID: unitID("Tablet 500 mg"), Name: "Tablet 500 mg", ConversionFactor: 1}, strip}, true},
		{"removing the smallest unit", []domain.ProductUnit{tablet, strip}, []domain.ProductUnit{strip}, true},
		{"the master entry was renamed but the unit is the same", []domain.ProductUnit{tablet, strip}, []domain.ProductUnit{{ID: tablet.ID, UnitID: tablet.UnitID, Name: "Tablet 500 mg", ConversionFactor: 1}, strip}, false},
		{"replacing the smallest unit row", []domain.ProductUnit{tablet}, []domain.ProductUnit{{ID: uuid.New(), UnitID: unitID("Tablet"), Name: "Tablet", ConversionFactor: 1}}, true},
		{"no current unit set", nil, []domain.ProductUnit{tablet}, false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := domain.SmallestUnitChanged(tt.current, tt.proposed); got != tt.want {
				t.Fatalf("SmallestUnitChanged = %v, want %v", got, tt.want)
			}
		})
	}
}

func TestValidateProduct(t *testing.T) {
	narcotic := domain.DrugClassNarcotic

	tests := []struct {
		name      string
		mutate    func(*domain.Product)
		wantCode  string
		wantField string
	}{
		{"valid drug", func(*domain.Product) {}, "", ""},
		{"blank code", func(p *domain.Product) { p.Code = " " }, "VALIDATION_FAILED", "code"},
		{"blank name", func(p *domain.Product) { p.Name = " " }, "VALIDATION_FAILED", "name"},
		{"unknown product type", func(p *domain.Product) { p.ProductType = "service" }, "VALIDATION_FAILED", "productType"},
		{"drug without a class", func(p *domain.Product) { p.DrugClass = nil }, "VALIDATION_FAILED", "drugClass"},
		{"unknown drug class", func(p *domain.Product) {
			p.DrugClass = ptr(domain.DrugClass("herbal"))
		}, "VALIDATION_FAILED", "drugClass"},
		{"general goods with a class", func(p *domain.Product) {
			p.ProductType = domain.ProductTypeGeneralGoods
			p.HET = nil
		}, "VALIDATION_FAILED", "drugClass"},
		{"controlled class without a prescription", func(p *domain.Product) {
			p.DrugClass = &narcotic
			p.RequiresPrescription = false
		}, "VALIDATION_FAILED", "requiresPrescription"},
		{"controlled class with a prescription", func(p *domain.Product) {
			p.DrugClass = &narcotic
			p.RequiresPrescription = true
		}, "", ""},
		{"OTC may or may not need a prescription", func(p *domain.Product) { p.RequiresPrescription = true }, "", ""},
		{"HET on general goods", func(p *domain.Product) {
			p.ProductType = domain.ProductTypeGeneralGoods
			p.DrugClass = nil
		}, "VALIDATION_FAILED", "hetAmount"},
		{"negative HET", func(p *domain.Product) { p.HET = ptr(mustMoney(t, "-1.00")) }, "VALIDATION_FAILED", "hetAmount"},
		{"negative reference cost", func(p *domain.Product) {
			p.ReferenceCost = mustMoney(t, "-0.01")
		}, "VALIDATION_FAILED", "referenceCostAmount"},
		{"max stock below min stock", func(p *domain.Product) {
			p.MinStock = ptr(mustQuantity(t, "10.0000"))
			p.MaxStock = ptr(mustQuantity(t, "5.0000"))
		}, "VALIDATION_FAILED", "maxStock"},
		{"negative min stock", func(p *domain.Product) {
			p.MinStock = ptr(mustQuantity(t, "-1.0000"))
		}, "VALIDATION_FAILED", "minStock"},
		{"negative buy period", func(p *domain.Product) { p.BuyPeriodDays = -1 }, "VALIDATION_FAILED", "buyPeriodDays"},
		{"buy period larger than an int32", func(p *domain.Product) { p.BuyPeriodDays = 1 << 31 }, "VALIDATION_FAILED", "buyPeriodDays"},
		{"no smallest unit", func(p *domain.Product) {
			p.Units = []domain.ProductUnit{{ID: uuid.New(), UnitID: unitID("Strip"), Name: "Strip", ConversionFactor: 10, SellingPrice: mustMoney(t, "9500.00")}}
		}, "SMALLEST_UNIT_REQUIRED", ""},
		{"unit price above HET", func(p *domain.Product) {
			p.Units = []domain.ProductUnit{
				{ID: uuid.New(), UnitID: unitID("Tablet"), Name: "Tablet", ConversionFactor: 1, SellingPrice: mustMoney(t, "1500.00")},
			}
		}, "PRICE_EXCEEDS_HET", ""},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			product := productBuilder(t)
			tt.mutate(&product)
			err := domain.ValidateProduct(product)
			if tt.wantCode == "" {
				if err != nil {
					t.Fatalf("ValidateProduct = %v, want no error", err)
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

func TestEffectiveBuyPeriodDays(t *testing.T) {
	tests := []struct {
		stored int
		want   int
	}{
		{0, 30},
		{-5, 30},
		{7, 7},
		{30, 30},
	}
	for _, tt := range tests {
		if got := domain.EffectiveBuyPeriodDays(tt.stored); got != tt.want {
			t.Errorf("EffectiveBuyPeriodDays(%d) = %d, want %d", tt.stored, got, tt.want)
		}
	}
}
