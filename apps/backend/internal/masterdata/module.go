// Package masterdata is the public interface of the masterdata module. Other
// modules import only this package; it is their way in (ADR-0001).
package masterdata

import (
	"context"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/masterdata/app"
	"github.com/erwana32/apotekerza/internal/masterdata/domain"
)

// The types below are aliases: callers use masterdata.Product without importing
// this module's domain/, app/, httpapi/, or store/ packages (ADR-0001).
// ErrCompanyNotFound is exported so a caller such as cmd/createadmin can tell
// a missing company from an unexpected database error without importing domain.
var ErrCompanyNotFound = domain.ErrCompanyNotFound

type (
	Product       = domain.Product
	ProductUnit   = domain.ProductUnit
	CategoryRef   = domain.CategoryRef
	Warehouse     = domain.Warehouse
	Rack          = domain.Rack
	RackRef       = domain.RackRef
	Contact       = domain.Contact
	TaxRule       = domain.TaxRule
	Company       = domain.Company
	Actor         = app.Actor
	AuditEvent    = app.AuditEvent
	AuditRecorder = app.AuditRecorder

	ListProductsInput = app.ListProductsInput
	ProductPage       = app.ProductPage
)

// Module is the public contract of masterdata. The six read methods are what
// other modules need; the HTTP layer also uses Service for the write endpoints
// that only the screens call.
type Module struct {
	service *app.Service
}

// New builds the masterdata module.
func New(service *app.Service) *Module {
	return &Module{service: service}
}

// GetProduct returns one product with its units (names read from the unit master),
// its categories (ids and names), and its rack (id and name, or absent).
func (m *Module) GetProduct(ctx context.Context, productID uuid.UUID) (Product, error) {
	return m.service.GetProduct(ctx, productID)
}

// ListProducts returns one page of products ordered by SKU.
func (m *Module) ListProducts(ctx context.Context, in ListProductsInput) (ProductPage, error) {
	return m.service.ListProducts(ctx, in)
}

// GetUnitConversion returns how many smallest units one unit of the product
// contains, e.g. 10 for a strip of 10 tablets.
func (m *Module) GetUnitConversion(ctx context.Context, productID uuid.UUID, unitName string) (int, error) {
	return m.service.GetUnitConversion(ctx, productID, unitName)
}

// GetContact returns one supplier or customer.
func (m *Module) GetContact(ctx context.Context, contactID uuid.UUID) (Contact, error) {
	return m.service.GetContact(ctx, contactID)
}

// GetCompany returns the pharmacy (or one of its child companies).
func (m *Module) GetCompany(ctx context.Context, companyID uuid.UUID) (Company, error) {
	return m.service.GetCompany(ctx, companyID)
}

// GetTaxRule returns one VAT rule.
func (m *Module) GetTaxRule(ctx context.Context, taxRuleID uuid.UUID) (TaxRule, error) {
	return m.service.GetTaxRule(ctx, taxRuleID)
}

// GetWarehouse returns one warehouse of the company. The company scopes the
// lookup, so a warehouse of another company is not found.
func (m *Module) GetWarehouse(ctx context.Context, companyID, warehouseID uuid.UUID) (Warehouse, error) {
	return m.service.GetWarehouse(ctx, companyID, warehouseID)
}

// GetRack returns one rack of the company. The company scopes the lookup, so a
// rack of another company is not found.
func (m *Module) GetRack(ctx context.Context, companyID, rackID uuid.UUID) (Rack, error) {
	return m.service.GetRack(ctx, companyID, rackID)
}

// Service returns the underlying service for this module's own HTTP layer. It
// is not part of the cross-module contract: other modules must use the methods
// above.
func (m *Module) Service() *app.Service {
	return m.service
}
