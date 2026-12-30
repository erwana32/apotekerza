package app

import (
	"context"
	"errors"
	"strings"

	"github.com/google/uuid"
	"github.com/shopspring/decimal"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/masterdata/store"
	"github.com/erwana32/apotekerza/internal/masterdata/store/gen"
	"github.com/erwana32/apotekerza/internal/platform/money"
)

// ProductUnitInput is one selling unit of a product as the caller sends it. ID
// is empty for a new unit; an update keeps the id of a row it already has, so
// the row (and any reference to it) keeps its identity.
type ProductUnitInput struct {
	ID               uuid.UUID
	UnitID           uuid.UUID
	ConversionFactor int
	SellingPrice     money.Money
}

// ProductInput is the editable part of the product master. The handler fills it
// from the request body; create and update share it because both replace every
// editable field.
type ProductInput struct {
	Code                 string
	Name                 string
	Manufacturer         *string
	ProductType          domain.ProductType
	DrugClass            *domain.DrugClass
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
	// RackID is the rack to assign; nil clears it. The id and name are resolved
	// from the rack master inside the transaction.
	RackID             *uuid.UUID
	IsSold             bool
	RegistrationNumber *string
	Indication         *string
	Notes              *string
	// CategoryIDs is the full set of categories of the product (at most 3); an
	// absent set clears them.
	CategoryIDs []uuid.UUID
	Units       []ProductUnitInput
}

// normalized trims every text field, uppercases the SKU, and turns an empty
// optional value into NULL. Doing it once here means every write path stores
// the same shape (the SKU is what makes the unique index case-insensitive).
func (in ProductInput) normalized() ProductInput {
	in.Code = domain.NormalizeProductCode(in.Code)
	in.Name = strings.TrimSpace(in.Name)
	in.Manufacturer = optionalText(in.Manufacturer)
	in.Barcode = optionalText(in.Barcode)
	in.ActiveIngredient = optionalText(in.ActiveIngredient)
	in.DosageForm = optionalText(in.DosageForm)
	in.RegistrationNumber = optionalText(in.RegistrationNumber)
	in.Indication = optionalText(in.Indication)
	in.Notes = optionalText(in.Notes)

	units := make([]ProductUnitInput, len(in.Units))
	for i, unit := range in.Units {
		units[i] = ProductUnitInput{
			ID:               unit.ID,
			UnitID:           unit.UnitID,
			ConversionFactor: unit.ConversionFactor,
			SellingPrice:     unit.SellingPrice,
		}
	}
	in.Units = units
	return in
}

// toDomain converts the input to the domain type. It does not validate: the
// caller runs domain.ValidateProduct, which is also what the tests exercise.
func (in ProductInput) toDomain(productID uuid.UUID) domain.Product {
	units := make([]domain.ProductUnit, 0, len(in.Units))
	for _, unit := range in.Units {
		units = append(units, domain.ProductUnit{
			ID:               unit.ID,
			ProductID:        productID,
			UnitID:           unit.UnitID,
			ConversionFactor: unit.ConversionFactor,
			SellingPrice:     unit.SellingPrice,
		})
	}
	return domain.Product{
		ID:                   productID,
		Code:                 in.Code,
		Name:                 in.Name,
		Manufacturer:         in.Manufacturer,
		ProductType:          in.ProductType,
		DrugClass:            in.DrugClass,
		RequiresPrescription: in.RequiresPrescription,
		TracksBatch:          in.TracksBatch,
		Barcode:              in.Barcode,
		TaxRuleID:            in.TaxRuleID,
		ReferenceCost:        in.ReferenceCost,
		HET:                  in.HET,
		MinStock:             in.MinStock,
		MaxStock:             in.MaxStock,
		BuyPeriodDays:        in.BuyPeriodDays,
		ActiveIngredient:     in.ActiveIngredient,
		DosageForm:           in.DosageForm,
		IsSold:               in.IsSold,
		RegistrationNumber:   in.RegistrationNumber,
		Indication:           in.Indication,
		Notes:                in.Notes,
		Units:                units,
	}
}

// productStoreError maps a store sentinel to the module's domain error, so the
// handler answers with a stable API code.
func productStoreError(err error) error {
	switch {
	case errors.Is(err, store.ErrProductNotFound):
		return domain.ErrProductNotFound
	case errors.Is(err, store.ErrProductCodeTaken):
		return domain.ErrProductCodeTaken
	case errors.Is(err, store.ErrBarcodeTaken):
		return domain.ErrBarcodeTaken
	}
	return err
}

// unitStoreError maps a unit store sentinel and reports the offending unit by id.
func unitStoreError(err error, unitID uuid.UUID) error {
	switch {
	case errors.Is(err, store.ErrUnitNameDuplicate):
		return domain.ErrUnitNameDuplicate.WithDetail("unitId", unitID.String())
	case errors.Is(err, store.ErrDuplicateSmallestUnit):
		return domain.ErrDuplicateSmallestUnit
	case errors.Is(err, store.ErrUnitNotFound):
		return domain.ErrValidation("units", "unit "+unitID.String()+" does not exist")
	}
	return err
}

// ensureTaxRule rejects a product that points at a tax rule that does not exist.
// An inactive rule is accepted: deactivating it hides it from the picker but
// must not force every product that already uses it to be edited.
func ensureTaxRule(ctx context.Context, queries *store.Queries, taxRuleID *uuid.UUID) error {
	if taxRuleID == nil {
		return nil
	}
	if _, err := queries.GetTaxRuleByID(ctx, *taxRuleID); errors.Is(err, store.ErrTaxRuleNotFound) {
		return domain.ErrValidation("taxRuleId", "unknown tax rule "+taxRuleID.String())
	} else if err != nil {
		return err
	}
	return nil
}

// insertProductParams builds the sqlc insert parameters. The generated types are
// an implementation detail of the store, so this conversion stays here. by is the
// actor: on insert it fills both columns, because the creator is also the person
// who touched the row last.
func insertProductParams(p domain.Product, by *uuid.UUID) gen.InsertProductParams {
	return gen.InsertProductParams{
		ID:                   p.ID,
		Code:                 p.Code,
		Name:                 p.Name,
		Manufacturer:         p.Manufacturer,
		ProductType:          string(p.ProductType),
		DrugClass:            drugClassText(p.DrugClass),
		RequiresPrescription: p.RequiresPrescription,
		TracksBatch:          p.TracksBatch,
		Barcode:              p.Barcode,
		TaxRuleID:            p.TaxRuleID,
		ReferenceCostAmount:  p.ReferenceCost.Decimal,
		HetAmount:            moneyDecimal(p.HET),
		MinStock:             quantityDecimal(p.MinStock),
		MaxStock:             quantityDecimal(p.MaxStock),
		BuyPeriodDays:        int32(p.BuyPeriodDays),
		ActiveIngredient:     p.ActiveIngredient,
		DosageForm:           p.DosageForm,
		RackID:               rackID(p.Rack),
		IsSold:               p.IsSold,
		RegistrationNumber:   p.RegistrationNumber,
		Indication:           p.Indication,
		Notes:                p.Notes,
		CreatedBy:            by,
		UpdatedBy:            by,
	}
}

// updateProductParams builds the sqlc update parameters, a full replace of every
// editable column. created_by is not here: it is set once and never changes.
func updateProductParams(p domain.Product, by *uuid.UUID) gen.UpdateProductParams {
	insert := insertProductParams(p, by)
	return gen.UpdateProductParams{
		ID:                   insert.ID,
		Code:                 insert.Code,
		Name:                 insert.Name,
		Manufacturer:         insert.Manufacturer,
		ProductType:          insert.ProductType,
		DrugClass:            insert.DrugClass,
		RequiresPrescription: insert.RequiresPrescription,
		TracksBatch:          insert.TracksBatch,
		Barcode:              insert.Barcode,
		TaxRuleID:            insert.TaxRuleID,
		ReferenceCostAmount:  insert.ReferenceCostAmount,
		HetAmount:            insert.HetAmount,
		MinStock:             insert.MinStock,
		MaxStock:             insert.MaxStock,
		BuyPeriodDays:        insert.BuyPeriodDays,
		ActiveIngredient:     insert.ActiveIngredient,
		DosageForm:           insert.DosageForm,
		RackID:               insert.RackID,
		IsSold:               insert.IsSold,
		RegistrationNumber:   insert.RegistrationNumber,
		Indication:           insert.Indication,
		Notes:                insert.Notes,
		UpdatedBy:            insert.UpdatedBy,
	}
}

// insertProductUnitParams builds the sqlc insert parameters of one unit.
func insertProductUnitParams(unit domain.ProductUnit, by *uuid.UUID) gen.InsertProductUnitParams {
	return gen.InsertProductUnitParams{
		ID:                 unit.ID,
		ProductID:          unit.ProductID,
		UnitID:             unit.UnitID,
		ConversionFactor:   int32(unit.ConversionFactor),
		SellingPriceAmount: unit.SellingPrice.Decimal,
		CreatedBy:          by,
		UpdatedBy:          by,
	}
}

// updateProductUnitParams builds the sqlc update parameters of one unit. The
// unit rows carry the actor too, so a price change is attributable per row; the
// API shows the product's actors, not the unit's.
func updateProductUnitParams(unit domain.ProductUnit, by *uuid.UUID) gen.UpdateProductUnitParams {
	return gen.UpdateProductUnitParams{
		ID:                 unit.ID,
		UnitID:             unit.UnitID,
		ConversionFactor:   int32(unit.ConversionFactor),
		SellingPriceAmount: unit.SellingPrice.Decimal,
		UpdatedBy:          by,
	}
}

// productAuditChanges describes what changed between two products. A create
// passes a zero before, so every set field is recorded as new.
func productAuditChanges(before, after domain.Product) map[string]any {
	changes := map[string]any{}
	change(changes, "code", before.Code, after.Code)
	change(changes, "name", before.Name, after.Name)
	diffOptional(changes, "manufacturer", before.Manufacturer, after.Manufacturer)
	change(changes, "productType", string(before.ProductType), string(after.ProductType))
	diffOptional(changes, "drugClass", before.DrugClass, after.DrugClass)
	change(changes, "requiresPrescription", before.RequiresPrescription, after.RequiresPrescription)
	change(changes, "tracksBatch", before.TracksBatch, after.TracksBatch)
	diffOptional(changes, "barcode", before.Barcode, after.Barcode)
	diffOptional(changes, "taxRuleId", before.TaxRuleID, after.TaxRuleID)
	diffDecimal(changes, "referenceCostAmount", &before.ReferenceCost.Decimal, &after.ReferenceCost.Decimal, money.MoneyScale)
	diffDecimal(changes, "hetAmount", moneyDecimal(before.HET), moneyDecimal(after.HET), money.MoneyScale)
	diffDecimal(changes, "minStock", quantityDecimal(before.MinStock), quantityDecimal(after.MinStock), money.QuantityScale)
	diffDecimal(changes, "maxStock", quantityDecimal(before.MaxStock), quantityDecimal(after.MaxStock), money.QuantityScale)
	change(changes, "buyPeriodDays", before.BuyPeriodDays, after.BuyPeriodDays)
	diffOptional(changes, "activeIngredient", before.ActiveIngredient, after.ActiveIngredient)
	diffOptional(changes, "dosageForm", before.DosageForm, after.DosageForm)
	change(changes, "categories", categoryNames(before.Categories), categoryNames(after.Categories))
	diffOptional(changes, "rackName", domain.RackName(before.Rack), domain.RackName(after.Rack))
	change(changes, "isSold", before.IsSold, after.IsSold)
	diffOptional(changes, "registrationNumber", before.RegistrationNumber, after.RegistrationNumber)
	diffOptional(changes, "indication", before.Indication, after.Indication)
	diffOptional(changes, "notes", before.Notes, after.Notes)

	for field, value := range unitAuditChanges(before.Units, after.Units) {
		changes[field] = value
	}
	return changes
}

// unitAuditChanges describes the unit set. A price move is recorded per unit as
// the unit name plus from → to, so the history shows which price moved. A row
// that moves to another unit of the master is recorded as the old name → the new
// name; a rename of the master entry itself is not a product change.
func unitAuditChanges(before, after []domain.ProductUnit) map[string]any {
	changes := map[string]any{}
	if len(before) == 0 {
		if len(after) > 0 {
			changes["units"] = map[string]any{"from": []any{}, "to": unitSnapshot(after)}
		}
		return changes
	}

	previous := make(map[uuid.UUID]domain.ProductUnit, len(before))
	for _, unit := range before {
		previous[unit.ID] = unit
	}

	var added, removed []string
	present := make(map[uuid.UUID]bool, len(after))
	for _, unit := range after {
		present[unit.ID] = true
		old, ok := previous[unit.ID]
		if !ok {
			added = append(added, unit.Name)
			continue
		}
		if old.UnitID != unit.UnitID {
			changes["unitName."+old.Name] = map[string]any{"from": old.Name, "to": unit.Name}
		}
		change(changes, "conversionFactor."+unit.Name, old.ConversionFactor, unit.ConversionFactor)
		if !old.SellingPrice.Equal(unit.SellingPrice.Decimal) {
			changes["unitPriceAmount."+unit.Name] = map[string]any{
				"from": old.SellingPrice.StringFixed(money.MoneyScale),
				"to":   unit.SellingPrice.StringFixed(money.MoneyScale),
			}
		}
	}
	for _, unit := range before {
		if !present[unit.ID] {
			removed = append(removed, unit.Name)
		}
	}
	if len(added) > 0 {
		changes["unitsAdded"] = added
	}
	if len(removed) > 0 {
		changes["unitsRemoved"] = removed
	}
	return changes
}

// unitSnapshot is the audit shape of a product's unit set at creation.
func unitSnapshot(units []domain.ProductUnit) []map[string]any {
	snapshot := make([]map[string]any, 0, len(units))
	for _, unit := range units {
		snapshot = append(snapshot, map[string]any{
			"unitName":           unit.Name,
			"conversionFactor":   unit.ConversionFactor,
			"sellingPriceAmount": unit.SellingPrice.StringFixed(money.MoneyScale),
		})
	}
	return snapshot
}

// drugClassText converts the optional domain class to the optional column.
func drugClassText(class *domain.DrugClass) *string {
	if class == nil {
		return nil
	}
	value := string(*class)
	return &value
}

// rackID exposes the id of an optional product rack for the write params.
func rackID(ref *domain.RackRef) *uuid.UUID {
	if ref == nil {
		return nil
	}
	return &ref.ID
}

// moneyDecimal exposes the exact decimal of an optional amount.
func moneyDecimal(amount *money.Money) *decimal.Decimal {
	if amount == nil {
		return nil
	}
	return &amount.Decimal
}

// quantityDecimal exposes the exact decimal of an optional quantity.
func quantityDecimal(quantity *money.Quantity) *decimal.Decimal {
	if quantity == nil {
		return nil
	}
	return &quantity.Decimal
}
