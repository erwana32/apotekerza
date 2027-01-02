package main

import (
	"context"

	"github.com/erwana32/apotekerza/internal/identity"
	"github.com/erwana32/apotekerza/internal/identity/app"
	identityhttp "github.com/erwana32/apotekerza/internal/identity/httpapi"
	"github.com/erwana32/apotekerza/internal/masterdata"
	masterdatahttp "github.com/erwana32/apotekerza/internal/masterdata/httpapi"
	platformhttp "github.com/erwana32/apotekerza/internal/platform/http"
	"github.com/erwana32/apotekerza/internal/platform/http/gen"
	"github.com/erwana32/apotekerza/internal/pos"
	poshttp "github.com/erwana32/apotekerza/internal/pos/httpapi"
	"github.com/erwana32/apotekerza/internal/purchase"
	purchasehttp "github.com/erwana32/apotekerza/internal/purchase/httpapi"
)

// apiHandler implements the generated strict server interface: the platform
// health operation plus everything in the identity module.
type apiHandler struct {
	*platformhttp.StrictHandler
	identity   *identityhttp.Handler
	masterdata *masterdatahttp.Handler
	purchase   *purchasehttp.Handler
	pos        *poshttp.Handler
}

func newAPIHandler(identityModule *identity.Module, masterdataModule *masterdata.Module, purchaseModule *purchase.Module, posModule *pos.Module) *apiHandler {
	return &apiHandler{
		StrictHandler: platformhttp.NewStrictHandler(),
		identity:      identityhttp.NewHandler(identityModule),
		masterdata:    masterdatahttp.NewHandler(masterdataModule),
		purchase:      purchasehttp.NewHandler(purchaseModule.Service(), purchaseActor),
		pos:           poshttp.NewHandler(posModule.Service(), posActor),
	}
}

// The generated interface requires every operation on one receiver, so the
// identity handler's methods are forwarded here.

func (h *apiHandler) Login(ctx context.Context, request gen.LoginRequestObject) (gen.LoginResponseObject, error) {
	return h.identity.Login(ctx, request)
}

func (h *apiHandler) Logout(ctx context.Context, request gen.LogoutRequestObject) (gen.LogoutResponseObject, error) {
	return h.identity.Logout(ctx, request)
}

func (h *apiHandler) GetMe(ctx context.Context, request gen.GetMeRequestObject) (gen.GetMeResponseObject, error) {
	return h.identity.GetMe(ctx, request)
}

func (h *apiHandler) ChangeOwnPassword(ctx context.Context, request gen.ChangeOwnPasswordRequestObject) (gen.ChangeOwnPasswordResponseObject, error) {
	return h.identity.ChangeOwnPassword(ctx, request)
}

func (h *apiHandler) ListUsers(ctx context.Context, request gen.ListUsersRequestObject) (gen.ListUsersResponseObject, error) {
	return h.identity.ListUsers(ctx, request)
}

func (h *apiHandler) CreateUser(ctx context.Context, request gen.CreateUserRequestObject) (gen.CreateUserResponseObject, error) {
	return h.identity.CreateUser(ctx, request)
}

func (h *apiHandler) GetUser(ctx context.Context, request gen.GetUserRequestObject) (gen.GetUserResponseObject, error) {
	return h.identity.GetUser(ctx, request)
}

func (h *apiHandler) UpdateUser(ctx context.Context, request gen.UpdateUserRequestObject) (gen.UpdateUserResponseObject, error) {
	return h.identity.UpdateUser(ctx, request)
}

func (h *apiHandler) ResetUserPassword(ctx context.Context, request gen.ResetUserPasswordRequestObject) (gen.ResetUserPasswordResponseObject, error) {
	return h.identity.ResetUserPassword(ctx, request)
}

func (h *apiHandler) ListAccessGroups(ctx context.Context, request gen.ListAccessGroupsRequestObject) (gen.ListAccessGroupsResponseObject, error) {
	return h.identity.ListAccessGroups(ctx, request)
}

func (h *apiHandler) CreateAccessGroup(ctx context.Context, request gen.CreateAccessGroupRequestObject) (gen.CreateAccessGroupResponseObject, error) {
	return h.identity.CreateAccessGroup(ctx, request)
}

func (h *apiHandler) GetAccessGroup(ctx context.Context, request gen.GetAccessGroupRequestObject) (gen.GetAccessGroupResponseObject, error) {
	return h.identity.GetAccessGroup(ctx, request)
}

func (h *apiHandler) UpdateAccessGroup(ctx context.Context, request gen.UpdateAccessGroupRequestObject) (gen.UpdateAccessGroupResponseObject, error) {
	return h.identity.UpdateAccessGroup(ctx, request)
}

func (h *apiHandler) ListPermissions(ctx context.Context, request gen.ListPermissionsRequestObject) (gen.ListPermissionsResponseObject, error) {
	return h.identity.ListPermissions(ctx, request)
}

func (h *apiHandler) ListAuditEvents(ctx context.Context, request gen.ListAuditEventsRequestObject) (gen.ListAuditEventsResponseObject, error) {
	return h.identity.ListAuditEvents(ctx, request)
}

// newStrictAPI builds the strict server with the identity guard installed as a
// middleware, so the permission check derived from the spec runs before every
// operation and cannot be forgotten for a new endpoint.
func newStrictAPI(identityModule *identity.Module, masterdataModule *masterdata.Module, purchaseModule *purchase.Module, posModule *pos.Module) gen.ServerInterface {
	return gen.NewStrictHandlerWithOptions(newAPIHandler(identityModule, masterdataModule, purchaseModule, posModule),
		[]gen.StrictMiddlewareFunc{identityhttp.NewGuard(identityModule.Service(), app.NewPermissionRegistry().Rules())},
		gen.StrictHTTPServerOptions{
			RequestErrorHandlerFunc:  identityhttp.WriteRequestError,
			ResponseErrorHandlerFunc: identityhttp.WriteDomainError,
		})
}

// The generated interface requires every operation on one receiver, so the
// masterdata handler's methods are forwarded here too.

func (h *apiHandler) ListProducts(ctx context.Context, request gen.ListProductsRequestObject) (gen.ListProductsResponseObject, error) {
	return h.masterdata.ListProducts(ctx, request)
}

func (h *apiHandler) CreateProduct(ctx context.Context, request gen.CreateProductRequestObject) (gen.CreateProductResponseObject, error) {
	return h.masterdata.CreateProduct(ctx, request)
}

func (h *apiHandler) GetProduct(ctx context.Context, request gen.GetProductRequestObject) (gen.GetProductResponseObject, error) {
	return h.masterdata.GetProduct(ctx, request)
}

func (h *apiHandler) UpdateProduct(ctx context.Context, request gen.UpdateProductRequestObject) (gen.UpdateProductResponseObject, error) {
	return h.masterdata.UpdateProduct(ctx, request)
}

func (h *apiHandler) ListContacts(ctx context.Context, request gen.ListContactsRequestObject) (gen.ListContactsResponseObject, error) {
	return h.masterdata.ListContacts(ctx, request)
}

func (h *apiHandler) CreateContact(ctx context.Context, request gen.CreateContactRequestObject) (gen.CreateContactResponseObject, error) {
	return h.masterdata.CreateContact(ctx, request)
}

func (h *apiHandler) GetContact(ctx context.Context, request gen.GetContactRequestObject) (gen.GetContactResponseObject, error) {
	return h.masterdata.GetContact(ctx, request)
}

func (h *apiHandler) UpdateContact(ctx context.Context, request gen.UpdateContactRequestObject) (gen.UpdateContactResponseObject, error) {
	return h.masterdata.UpdateContact(ctx, request)
}

func (h *apiHandler) ListTaxRules(ctx context.Context, request gen.ListTaxRulesRequestObject) (gen.ListTaxRulesResponseObject, error) {
	return h.masterdata.ListTaxRules(ctx, request)
}

func (h *apiHandler) CreateTaxRule(ctx context.Context, request gen.CreateTaxRuleRequestObject) (gen.CreateTaxRuleResponseObject, error) {
	return h.masterdata.CreateTaxRule(ctx, request)
}

func (h *apiHandler) GetTaxRule(ctx context.Context, request gen.GetTaxRuleRequestObject) (gen.GetTaxRuleResponseObject, error) {
	return h.masterdata.GetTaxRule(ctx, request)
}

func (h *apiHandler) UpdateTaxRule(ctx context.Context, request gen.UpdateTaxRuleRequestObject) (gen.UpdateTaxRuleResponseObject, error) {
	return h.masterdata.UpdateTaxRule(ctx, request)
}

func (h *apiHandler) ListProductCategories(ctx context.Context, request gen.ListProductCategoriesRequestObject) (gen.ListProductCategoriesResponseObject, error) {
	return h.masterdata.ListProductCategories(ctx, request)
}

func (h *apiHandler) CreateProductCategory(ctx context.Context, request gen.CreateProductCategoryRequestObject) (gen.CreateProductCategoryResponseObject, error) {
	return h.masterdata.CreateProductCategory(ctx, request)
}

func (h *apiHandler) GetProductCategory(ctx context.Context, request gen.GetProductCategoryRequestObject) (gen.GetProductCategoryResponseObject, error) {
	return h.masterdata.GetProductCategory(ctx, request)
}

func (h *apiHandler) UpdateProductCategory(ctx context.Context, request gen.UpdateProductCategoryRequestObject) (gen.UpdateProductCategoryResponseObject, error) {
	return h.masterdata.UpdateProductCategory(ctx, request)
}

func (h *apiHandler) ListUnits(ctx context.Context, request gen.ListUnitsRequestObject) (gen.ListUnitsResponseObject, error) {
	return h.masterdata.ListUnits(ctx, request)
}

func (h *apiHandler) CreateUnit(ctx context.Context, request gen.CreateUnitRequestObject) (gen.CreateUnitResponseObject, error) {
	return h.masterdata.CreateUnit(ctx, request)
}

func (h *apiHandler) GetUnit(ctx context.Context, request gen.GetUnitRequestObject) (gen.GetUnitResponseObject, error) {
	return h.masterdata.GetUnit(ctx, request)
}

func (h *apiHandler) UpdateUnit(ctx context.Context, request gen.UpdateUnitRequestObject) (gen.UpdateUnitResponseObject, error) {
	return h.masterdata.UpdateUnit(ctx, request)
}

func (h *apiHandler) ListWarehouses(ctx context.Context, request gen.ListWarehousesRequestObject) (gen.ListWarehousesResponseObject, error) {
	return h.masterdata.ListWarehouses(ctx, request)
}

func (h *apiHandler) CreateWarehouse(ctx context.Context, request gen.CreateWarehouseRequestObject) (gen.CreateWarehouseResponseObject, error) {
	return h.masterdata.CreateWarehouse(ctx, request)
}

func (h *apiHandler) GetWarehouse(ctx context.Context, request gen.GetWarehouseRequestObject) (gen.GetWarehouseResponseObject, error) {
	return h.masterdata.GetWarehouse(ctx, request)
}

func (h *apiHandler) UpdateWarehouse(ctx context.Context, request gen.UpdateWarehouseRequestObject) (gen.UpdateWarehouseResponseObject, error) {
	return h.masterdata.UpdateWarehouse(ctx, request)
}

func (h *apiHandler) ListRacks(ctx context.Context, request gen.ListRacksRequestObject) (gen.ListRacksResponseObject, error) {
	return h.masterdata.ListRacks(ctx, request)
}

func (h *apiHandler) CreateRack(ctx context.Context, request gen.CreateRackRequestObject) (gen.CreateRackResponseObject, error) {
	return h.masterdata.CreateRack(ctx, request)
}

func (h *apiHandler) GetRack(ctx context.Context, request gen.GetRackRequestObject) (gen.GetRackResponseObject, error) {
	return h.masterdata.GetRack(ctx, request)
}

func (h *apiHandler) UpdateRack(ctx context.Context, request gen.UpdateRackRequestObject) (gen.UpdateRackResponseObject, error) {
	return h.masterdata.UpdateRack(ctx, request)
}

func (h *apiHandler) GetGeneralSettings(ctx context.Context, request gen.GetGeneralSettingsRequestObject) (gen.GetGeneralSettingsResponseObject, error) {
	return h.masterdata.GetGeneralSettings(ctx, request)
}

func (h *apiHandler) UpdateGeneralSettings(ctx context.Context, request gen.UpdateGeneralSettingsRequestObject) (gen.UpdateGeneralSettingsResponseObject, error) {
	return h.masterdata.UpdateGeneralSettings(ctx, request)
}

func (h *apiHandler) GetCompany(ctx context.Context, request gen.GetCompanyRequestObject) (gen.GetCompanyResponseObject, error) {
	return h.masterdata.GetCompany(ctx, request)
}

func (h *apiHandler) UpdateCompany(ctx context.Context, request gen.UpdateCompanyRequestObject) (gen.UpdateCompanyResponseObject, error) {
	return h.masterdata.UpdateCompany(ctx, request)
}

// And the purchase handler's methods.

func (h *apiHandler) ListGoodsReceipts(ctx context.Context, request gen.ListGoodsReceiptsRequestObject) (gen.ListGoodsReceiptsResponseObject, error) {
	return h.purchase.ListGoodsReceipts(ctx, request)
}

func (h *apiHandler) ReceiveGoods(ctx context.Context, request gen.ReceiveGoodsRequestObject) (gen.ReceiveGoodsResponseObject, error) {
	return h.purchase.ReceiveGoods(ctx, request)
}

func (h *apiHandler) PreviewGoodsReceipt(ctx context.Context, request gen.PreviewGoodsReceiptRequestObject) (gen.PreviewGoodsReceiptResponseObject, error) {
	return h.purchase.PreviewGoodsReceipt(ctx, request)
}

func (h *apiHandler) CancelGoodsReceipt(ctx context.Context, request gen.CancelGoodsReceiptRequestObject) (gen.CancelGoodsReceiptResponseObject, error) {
	return h.purchase.CancelGoodsReceipt(ctx, request)
}

func (h *apiHandler) GetGoodsReceipt(ctx context.Context, request gen.GetGoodsReceiptRequestObject) (gen.GetGoodsReceiptResponseObject, error) {
	return h.purchase.GetGoodsReceipt(ctx, request)
}

// And the pos handler's methods.

func (h *apiHandler) PreviewSale(ctx context.Context, request gen.PreviewSaleRequestObject) (gen.PreviewSaleResponseObject, error) {
	return h.pos.PreviewSale(ctx, request)
}

func (h *apiHandler) CreateSale(ctx context.Context, request gen.CreateSaleRequestObject) (gen.CreateSaleResponseObject, error) {
	return h.pos.CreateSale(ctx, request)
}

// posActor is purchaseActor for pos.
func posActor(ctx context.Context) (pos.Actor, error) {
	session, ok := identity.SessionFromContext(ctx)
	if !ok {
		return pos.Actor{}, identity.ErrSessionExpired
	}
	return pos.Actor{UserID: session.UserID, CompanyID: session.CompanyID}, nil
}

func (h *apiHandler) ListSales(ctx context.Context, request gen.ListSalesRequestObject) (gen.ListSalesResponseObject, error) {
	return h.pos.ListSales(ctx, request)
}

func (h *apiHandler) GetSale(ctx context.Context, request gen.GetSaleRequestObject) (gen.GetSaleResponseObject, error) {
	return h.pos.GetSale(ctx, request)
}
