package httpapi

import (
	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/platform/http/gen"
	"github.com/erwana32/apotekerza/internal/platform/money"
	openapi_types "github.com/oapi-codegen/runtime/types"
)

// toAPIProduct maps a domain product to the API shape. Money and quantities are
// decimal strings at their fixed scale, never JSON numbers.
func toAPIProduct(p domain.Product) gen.Product {
	result := gen.Product{
		Id:                   openapi_types.UUID(p.ID),
		Code:                 p.Code,
		Name:                 p.Name,
		Manufacturer:         p.Manufacturer,
		ProductType:          gen.ProductType(p.ProductType),
		RequiresPrescription: p.RequiresPrescription,
		TracksBatch:          p.TracksBatch,
		Barcode:              p.Barcode,
		ReferenceCostAmount:  p.ReferenceCost.StringFixed(money.MoneyScale),
		BuyPeriodDays:        p.BuyPeriodDays,
		ActiveIngredient:     p.ActiveIngredient,
		DosageForm:           p.DosageForm,
		IsSold:               p.IsSold,
		RegistrationNumber:   p.RegistrationNumber,
		Indication:           p.Indication,
		Notes:                p.Notes,
		Categories:           toAPICategoryRefs(p.Categories),
		Units:                make([]gen.ProductUnit, 0, len(p.Units)),
		CreatedAt:            p.CreatedAt,
		CreatedBy:            toAPIUserRef(p.CreatedBy),
		UpdatedAt:            p.UpdatedAt,
		UpdatedBy:            toAPIUserRef(p.UpdatedBy),
	}
	if p.Rack != nil {
		result.Rack = &gen.RackRef{
			Id:   openapi_types.UUID(p.Rack.ID),
			Name: p.Rack.Name,
		}
	}
	if p.DrugClass != nil {
		class := gen.DrugClass(*p.DrugClass)
		result.DrugClass = &class
	}
	if p.TaxRuleID != nil {
		id := openapi_types.UUID(*p.TaxRuleID)
		result.TaxRuleId = &id
	}
	if p.HET != nil {
		amount := p.HET.StringFixed(money.MoneyScale)
		result.HetAmount = &amount
	}
	if p.MinStock != nil {
		quantity := p.MinStock.StringFixed(money.QuantityScale)
		result.MinStock = &quantity
	}
	if p.MaxStock != nil {
		quantity := p.MaxStock.StringFixed(money.QuantityScale)
		result.MaxStock = &quantity
	}
	for _, unit := range p.Units {
		result.Units = append(result.Units, toAPIProductUnit(unit))
	}
	return result
}

// toAPIProductUnit maps one selling unit. A unit id is always set on a stored
// row: the service assigns a UUIDv7 before writing it.
func toAPIProductUnit(unit domain.ProductUnit) gen.ProductUnit {
	return gen.ProductUnit{
		Id:                 openapi_types.UUID(unit.ID),
		UnitId:             openapi_types.UUID(unit.UnitID),
		UnitName:           unit.Name,
		ConversionFactor:   unit.ConversionFactor,
		SellingPriceAmount: unit.SellingPrice.StringFixed(money.MoneyScale),
	}
}
