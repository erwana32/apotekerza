package httpapi

import (
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/platform/money"
)

func TestToAPIProduct_MapsActorsAndExactDecimals(t *testing.T) {
	actorID := uuid.New()
	productID := uuid.New()
	unitID := uuid.New()
	price, err := money.NewMoney("4500.00")
	if err != nil {
		t.Fatalf("parse price: %v", err)
	}
	cost, err := money.NewMoney("500.00")
	if err != nil {
		t.Fatalf("parse cost: %v", err)
	}
	het, err := money.NewMoney("1500.00")
	if err != nil {
		t.Fatalf("parse HET: %v", err)
	}
	minStock, err := money.NewQuantity("10.0000")
	if err != nil {
		t.Fatalf("parse min stock: %v", err)
	}

	product := domain.Product{
		ID:            productID,
		Code:          "OBT-0001",
		Name:          "Paracetamol 500 mg",
		ProductType:   domain.ProductTypeDrug,
		ReferenceCost: cost,
		HET:           &het,
		MinStock:      &minStock,
		CreatedAt:     time.Now(),
		CreatedBy:     &domain.UserRef{ID: actorID, DisplayName: "Uji Pertama"},
		UpdatedBy:     &domain.UserRef{ID: actorID, DisplayName: "Uji Pertama"},
		Units: []domain.ProductUnit{{
			ID: unitID, Name: "Strip", ConversionFactor: 10, SellingPrice: price,
		}},
	}

	got := toAPIProduct(product)
	if got.ReferenceCostAmount != "500.00" || got.HetAmount == nil || *got.HetAmount != "1500.00" {
		t.Fatalf("money = %q / %v, want 500.00 / 1500.00", got.ReferenceCostAmount, got.HetAmount)
	}
	if got.MinStock == nil || *got.MinStock != "10.0000" {
		t.Fatalf("minStock = %v, want 10.0000", got.MinStock)
	}
	if got.CreatedBy == nil || uuid.UUID(got.CreatedBy.Id) != actorID || got.CreatedBy.DisplayName != "Uji Pertama" {
		t.Fatalf("createdBy = %+v", got.CreatedBy)
	}
	if got.UpdatedBy == nil || got.UpdatedBy.DisplayName != "Uji Pertama" {
		t.Fatalf("updatedBy = %+v", got.UpdatedBy)
	}
	if len(got.Units) != 1 || got.Units[0].SellingPriceAmount != "4500.00" {
		t.Fatalf("units = %+v", got.Units)
	}
}

func TestToAPIUserRef_NilMeansAbsent(t *testing.T) {
	if ref := toAPIUserRef(nil); ref != nil {
		t.Fatalf("nil ref = %+v, want nil", ref)
	}
}
