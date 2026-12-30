// Package httpapi holds the masterdata HTTP handlers. They are thin: read the
// request, call the service, map the result. Business rules and transactions
// live in app/ (backend AGENTS.md).
package httpapi

import (
	"context"

	"github.com/google/uuid"
	"github.com/shopspring/decimal"

	"github.com/erwana32/apotekerza/internal/identity"
	"github.com/erwana32/apotekerza/internal/masterdata/app"
	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/platform/http/gen"
	"github.com/erwana32/apotekerza/internal/platform/money"
	"github.com/erwana32/apotekerza/internal/platform/pagination"
	openapi_types "github.com/oapi-codegen/runtime/types"
)

// Handler implements the generated strict server interface for masterdata
// operations. It holds only the module: a use case gets the pool and the audit
// recorder from the service the module was built with.
type Handler struct {
	module masterdataModule
}

// masterdataModule is the small part of the public module the HTTP layer uses.
// It is a local interface so a handler can be tested with a stub, and it never
// reaches into another module's internals (ADR-0001).
type masterdataModule interface {
	Service() *app.Service
}

// NewHandler builds the masterdata HTTP handler.
func NewHandler(module masterdataModule) *Handler {
	return &Handler{module: module}
}

// actorFrom reads the signed-in user from the request context. The guard put it
// there; a guarded operation without a session is a contract bug, so it fails
// closed rather than writing created_by as a system action.
func actorFrom(ctx context.Context) (app.Actor, error) {
	session, ok := identity.SessionFromContext(ctx)
	if !ok {
		return app.Actor{}, identity.ErrSessionExpired
	}
	return app.Actor{
		UserID:      session.UserID,
		CompanyID:   session.CompanyID,
		DisplayName: session.DisplayName,
	}, nil
}

// productBody is the shared shape of the create and update requests. The two
// generated structs have identical fields, so the create body converts to it.
type productBody = gen.UpdateProductRequest

func createProductBody(body *gen.CreateProductRequest) productBody {
	return productBody(*body)
}

// productInput maps the request body to the service input. Decimal strings are
// parsed here: a malformed amount is a validation error on its own field, never
// a silent rounding or a float conversion (hard rule 3).
func productInput(body productBody) (app.ProductInput, error) {
	referenceCost, err := moneyValue(body.ReferenceCostAmount, "referenceCostAmount")
	if err != nil {
		return app.ProductInput{}, err
	}
	in := app.ProductInput{
		Code:                 body.Code,
		Name:                 body.Name,
		Manufacturer:         body.Manufacturer,
		ProductType:          domain.ProductType(body.ProductType),
		RequiresPrescription: boolValue(body.RequiresPrescription),
		TracksBatch:          body.TracksBatch,
		Barcode:              body.Barcode,
		ReferenceCost:        referenceCost,
		BuyPeriodDays:        0,
		ActiveIngredient:     body.ActiveIngredient,
		DosageForm:           body.DosageForm,
		IsSold:               body.IsSold,
		RegistrationNumber:   body.RegistrationNumber,
		Indication:           body.Indication,
		Notes:                body.Notes,
		Units:                make([]app.ProductUnitInput, 0, len(body.Units)),
	}
	if body.CategoryIds != nil {
		in.CategoryIDs = make([]uuid.UUID, 0, len(*body.CategoryIds))
		for _, id := range *body.CategoryIds {
			in.CategoryIDs = append(in.CategoryIDs, uuid.UUID(id))
		}
	}
	if body.RackId != nil {
		rackID := uuid.UUID(*body.RackId)
		in.RackID = &rackID
	}
	if body.BuyPeriodDays != nil {
		in.BuyPeriodDays = *body.BuyPeriodDays
	}
	if body.DrugClass != nil {
		class := domain.DrugClass(*body.DrugClass)
		in.DrugClass = &class
	}
	if body.TaxRuleId != nil {
		id := uuid.UUID(*body.TaxRuleId)
		in.TaxRuleID = &id
	}
	if body.HetAmount != nil {
		amount, err := moneyValue(*body.HetAmount, "hetAmount")
		if err != nil {
			return app.ProductInput{}, err
		}
		in.HET = &amount
	}
	if body.MinStock != nil {
		quantity, err := quantityValue(*body.MinStock, "minStock")
		if err != nil {
			return app.ProductInput{}, err
		}
		in.MinStock = &quantity
	}
	if body.MaxStock != nil {
		quantity, err := quantityValue(*body.MaxStock, "maxStock")
		if err != nil {
			return app.ProductInput{}, err
		}
		in.MaxStock = &quantity
	}
	for _, unit := range body.Units {
		price, err := moneyValue(unit.SellingPriceAmount, "sellingPriceAmount")
		if err != nil {
			return app.ProductInput{}, err
		}
		inputUnit := app.ProductUnitInput{
			UnitID:           uuid.UUID(unit.UnitId),
			ConversionFactor: unit.ConversionFactor,
			SellingPrice:     price,
		}
		if unit.Id != nil {
			inputUnit.ID = uuid.UUID(*unit.Id)
		}
		in.Units = append(in.Units, inputUnit)
	}
	return in, nil
}

// masterCreateInput and masterUpdateInput map the one or two fields of a small
// master request. A create has no active flag: the entry starts active.
func masterCreateInput(name string) app.MasterInput {
	return app.MasterInput{Name: name, IsActive: true}
}

func masterUpdateInput(name string, isActive bool) app.MasterInput {
	return app.MasterInput{Name: name, IsActive: isActive}
}

// masterListInput maps the list parameters both small masters share; nil means no
// filter and is passed through as nil, not as false.
func masterListInput(limit *gen.Limit, cursor *gen.Cursor, search *string, isActive *bool) app.ListMastersInput {
	return app.ListMastersInput{
		Limit:    limitOrDefault(limit),
		Cursor:   cursorOrEmpty(cursor),
		Search:   stringOrEmpty(search),
		IsActive: isActive,
	}
}

func contactInput(body *gen.CreateContactRequest) app.ContactInput {
	return app.ContactInput{
		IsSupplier: body.IsSupplier,
		IsCustomer: body.IsCustomer,
		IsPBF:      body.IsPbf,
		Name:       body.Name,
		Address:    body.Address,
		Phone:      body.Phone,
		Email:      body.Email,
		Notes:      body.Notes,
		IsActive:   body.IsActive,
	}
}

// contactListInput maps the list filters to the service input; nil means no
// filter and is passed through as nil, not as false.
func contactListInput(params gen.ListContactsParams) app.ListContactsInput {
	return app.ListContactsInput{
		Limit:      limitOrDefault(params.Limit),
		Cursor:     cursorOrEmpty(params.Cursor),
		Search:     stringOrEmpty(params.Search),
		IsSupplier: params.IsSupplier,
		IsCustomer: params.IsCustomer,
		IsActive:   params.IsActive,
	}
}

func updateContactInput(body *gen.UpdateContactRequest) app.ContactInput {
	return app.ContactInput{
		IsSupplier: body.IsSupplier,
		IsCustomer: body.IsCustomer,
		IsPBF:      body.IsPbf,
		Name:       body.Name,
		Address:    body.Address,
		Phone:      body.Phone,
		Email:      body.Email,
		Notes:      body.Notes,
		IsActive:   body.IsActive,
	}
}

func taxRuleInput(body *gen.CreateTaxRuleRequest) (app.TaxRuleInput, error) {
	rate, err := percentValue(body.RatePercent, "ratePercent")
	if err != nil {
		return app.TaxRuleInput{}, err
	}
	return app.TaxRuleInput{Name: body.Name, RatePercent: rate, IsActive: body.IsActive}, nil
}

func updateTaxRuleInput(body *gen.UpdateTaxRuleRequest) (app.TaxRuleInput, error) {
	rate, err := percentValue(body.RatePercent, "ratePercent")
	if err != nil {
		return app.TaxRuleInput{}, err
	}
	return app.TaxRuleInput{Name: body.Name, RatePercent: rate, IsActive: body.IsActive}, nil
}

func companyInput(body *gen.UpdateCompanyRequest) app.CompanyInput {
	return app.CompanyInput{
		Name:                 body.Name,
		LicenceNumber:        body.LicenceNumber,
		PharmacistInCharge:   body.PharmacistInCharge,
		PharmacistSIPANumber: body.PharmacistSipaNumber,
		PharmacistSTRANumber: body.PharmacistStraNumber,
		Address:              body.Address,
		Phone:                body.Phone,
		Email:                body.Email,
		IsActive:             body.IsActive,
	}
}

// moneyValue parses an exact money string into Money.
func moneyValue(value gen.Money, field string) (money.Money, error) {
	amount, err := money.NewMoney(value)
	if err != nil {
		return money.Money{}, domain.ErrValidation(field, "must be a decimal string with at most two decimals")
	}
	return amount, nil
}

// quantityValue parses an exact quantity string into Quantity.
func quantityValue(value gen.Quantity, field string) (money.Quantity, error) {
	quantity, err := money.NewQuantity(value)
	if err != nil {
		return money.Quantity{}, domain.ErrValidation(field, "must be a decimal string with at most four decimals")
	}
	return quantity, nil
}

// percentValue parses a rate as the percent the user typed (11.00 for 11%).
func percentValue(value gen.Percent, field string) (decimal.Decimal, error) {
	rate, err := decimal.NewFromString(value)
	if err != nil {
		return decimal.Decimal{}, domain.ErrValidation(field, "must be a decimal string")
	}
	return rate, nil
}

func boolValue(value *bool) bool {
	return value != nil && *value
}

func limitOrDefault(limit *gen.Limit) int {
	if limit == nil {
		return pagination.DefaultLimit
	}
	value := int(*limit)
	if value < 1 || value > pagination.MaxLimit {
		return pagination.DefaultLimit
	}
	return value
}

func cursorOrEmpty(cursor *gen.Cursor) string {
	if cursor == nil {
		return ""
	}
	return string(*cursor)
}

func stringOrEmpty(value *string) string {
	if value == nil {
		return ""
	}
	return *value
}

// uuidValue converts the generated UUID alias to the standard type.
func uuidValue(value openapi_types.UUID) uuid.UUID {
	return uuid.UUID(value)
}
