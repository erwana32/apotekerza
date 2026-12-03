package app

import (
	"testing"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/platform/money"
)

// testMoney parses an amount or fails the test.
func testMoney(t *testing.T, value string) money.Money {
	t.Helper()
	amount, err := money.NewMoney(value)
	if err != nil {
		t.Fatalf("parse money %q: %v", value, err)
	}
	return amount
}

func TestProductInput_NormalizesText(t *testing.T) {
	blank := "   "
	unitRef := uuid.New()
	in := ProductInput{
		Code:     " obt-0001 ",
		Name:     " Paracetamol 500 mg ",
		Barcode:  &blank,
		Notes:    &blank,
		MinStock: nil,
		Units:    []ProductUnitInput{{UnitID: unitRef, ConversionFactor: 1, SellingPrice: testMoney(t, "500.00")}},
	}

	got := in.normalized()
	if got.Code != "OBT-0001" {
		t.Fatalf("code = %q, want OBT-0001", got.Code)
	}
	if got.Name != "Paracetamol 500 mg" {
		t.Fatalf("name = %q", got.Name)
	}
	// An empty optional value becomes NULL, so "no value" has one form.
	if got.Barcode != nil {
		t.Fatalf("blank barcode = %q, want nil", *got.Barcode)
	}
	if got.Notes != nil {
		t.Fatalf("blank notes = %q, want nil", *got.Notes)
	}
	// The unit is a reference to the unit master: normalizing never touches it.
	if got.Units[0].UnitID != unitRef {
		t.Fatalf("unit id = %s, want %s", got.Units[0].UnitID, unitRef)
	}
}

func TestUnitAuditChanges_RecordsPricePerUnit(t *testing.T) {
	tablet := domain.ProductUnit{
		ID: uuid.New(), Name: "Tablet", ConversionFactor: 1, SellingPrice: testMoney(t, "500.00"),
	}
	strip := domain.ProductUnit{
		ID: uuid.New(), Name: "Strip", ConversionFactor: 10, SellingPrice: testMoney(t, "4500.00"),
	}
	raisedTablet := tablet
	raisedTablet.SellingPrice = testMoney(t, "550.00")

	changes := unitAuditChanges([]domain.ProductUnit{tablet, strip}, []domain.ProductUnit{raisedTablet, strip})
	entry, ok := changes["unitPriceAmount.Tablet"].(map[string]any)
	if !ok {
		t.Fatalf("changes = %v, want a unitPriceAmount.Tablet entry", changes)
	}
	if entry["from"] != "500.00" || entry["to"] != "550.00" {
		t.Fatalf("price change = %v, want 500.00 -> 550.00", entry)
	}
	if _, unchanged := changes["unitPriceAmount.Strip"]; unchanged {
		t.Fatal("an unchanged price was recorded")
	}
}

func TestUnitAuditChanges_AddedAndRemoved(t *testing.T) {
	tablet := domain.ProductUnit{
		ID: uuid.New(), Name: "Tablet", ConversionFactor: 1, SellingPrice: testMoney(t, "500.00"),
	}
	strip := domain.ProductUnit{
		ID: uuid.New(), Name: "Strip", ConversionFactor: 10, SellingPrice: testMoney(t, "4500.00"),
	}

	added := unitAuditChanges([]domain.ProductUnit{tablet}, []domain.ProductUnit{tablet, strip})
	if names, ok := added["unitsAdded"].([]string); !ok || len(names) != 1 || names[0] != "Strip" {
		t.Fatalf("unitsAdded = %v, want [Strip]", added["unitsAdded"])
	}

	removed := unitAuditChanges([]domain.ProductUnit{tablet, strip}, []domain.ProductUnit{tablet})
	if names, ok := removed["unitsRemoved"].([]string); !ok || len(names) != 1 || names[0] != "Strip" {
		t.Fatalf("unitsRemoved = %v, want [Strip]", removed["unitsRemoved"])
	}
}

func TestUnitAuditChanges_CreateRecordsTheUnitSet(t *testing.T) {
	tablet := domain.ProductUnit{
		ID: uuid.New(), Name: "Tablet", ConversionFactor: 1, SellingPrice: testMoney(t, "500.00"),
	}

	changes := unitAuditChanges(nil, []domain.ProductUnit{tablet})
	entry, ok := changes["units"].(map[string]any)
	if !ok {
		t.Fatalf("changes = %v, want a units snapshot", changes)
	}
	snapshot, ok := entry["to"].([]map[string]any)
	if !ok || len(snapshot) != 1 {
		t.Fatalf("snapshot = %v, want one unit", entry["to"])
	}
	if snapshot[0]["unitName"] != "Tablet" || snapshot[0]["sellingPriceAmount"] != "500.00" {
		t.Fatalf("snapshot unit = %v", snapshot[0])
	}
}

func TestUnitAuditChanges_ChoosingAnotherUnitIsRecordedByName(t *testing.T) {
	tablet := domain.ProductUnit{
		ID: uuid.New(), UnitID: uuid.New(), Name: "Tablet", ConversionFactor: 1, SellingPrice: testMoney(t, "500.00"),
	}
	capsule := tablet
	capsule.UnitID, capsule.Name = uuid.New(), "Kapsul"

	changes := unitAuditChanges([]domain.ProductUnit{tablet}, []domain.ProductUnit{capsule})
	entry, ok := changes["unitName.Tablet"].(map[string]any)
	if !ok || entry["from"] != "Tablet" || entry["to"] != "Kapsul" {
		t.Fatalf("changes = %v, want unitName.Tablet Tablet -> Kapsul", changes)
	}
}

func TestProductAuditChanges_Categories(t *testing.T) {
	flu := domain.CategoryRef{ID: uuid.New(), Name: "Flu & Batuk"}
	free := domain.CategoryRef{ID: uuid.New(), Name: "Obat Bebas"}

	created := productAuditChanges(domain.Product{}, domain.Product{Categories: []domain.CategoryRef{flu, free}})
	entry, ok := created["categories"].(map[string]any)
	if !ok {
		t.Fatalf("create changes = %v, want a categories entry", created)
	}
	if to, _ := entry["to"].([]string); len(to) != 2 || to[0] != "Flu & Batuk" || to[1] != "Obat Bebas" {
		t.Fatalf("categories to = %v, want both names", entry["to"])
	}

	replaced := productAuditChanges(
		domain.Product{Categories: []domain.CategoryRef{flu, free}},
		domain.Product{Categories: []domain.CategoryRef{free}},
	)
	if _, ok := replaced["categories"]; !ok {
		t.Fatalf("a removed category was not recorded: %v", replaced)
	}

	// The same set, or none against none, is not history.
	same := productAuditChanges(domain.Product{Categories: []domain.CategoryRef{free}}, domain.Product{Categories: []domain.CategoryRef{free}})
	none := productAuditChanges(domain.Product{}, domain.Product{Categories: []domain.CategoryRef{}})
	if _, ok := same["categories"]; ok {
		t.Fatal("an unchanged category set was recorded")
	}
	if _, ok := none["categories"]; ok {
		t.Fatal("an empty set against a missing set was recorded")
	}
}
