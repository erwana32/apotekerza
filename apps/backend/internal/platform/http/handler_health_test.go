package http

import (
	"context"
	nethttp "net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/erwana32/apotekerza/internal/platform/http/gen"
)

// healthOnlyServer implements the generated strict interface for the health
// operation only. Since the identity endpoints joined the spec, the package's
// StrictHandler is composed by cmd/server; a test that exercises one route does
// not need the other operations.
type healthOnlyServer struct {
	*StrictHandler
}

func (healthOnlyServer) Login(context.Context, gen.LoginRequestObject) (gen.LoginResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) Logout(context.Context, gen.LogoutRequestObject) (gen.LogoutResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) GetMe(context.Context, gen.GetMeRequestObject) (gen.GetMeResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) ChangeOwnPassword(context.Context, gen.ChangeOwnPasswordRequestObject) (gen.ChangeOwnPasswordResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) ListUsers(context.Context, gen.ListUsersRequestObject) (gen.ListUsersResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) CreateUser(context.Context, gen.CreateUserRequestObject) (gen.CreateUserResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) GetUser(context.Context, gen.GetUserRequestObject) (gen.GetUserResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) UpdateUser(context.Context, gen.UpdateUserRequestObject) (gen.UpdateUserResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) ResetUserPassword(context.Context, gen.ResetUserPasswordRequestObject) (gen.ResetUserPasswordResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) ListAccessGroups(context.Context, gen.ListAccessGroupsRequestObject) (gen.ListAccessGroupsResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) CreateAccessGroup(context.Context, gen.CreateAccessGroupRequestObject) (gen.CreateAccessGroupResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) GetAccessGroup(context.Context, gen.GetAccessGroupRequestObject) (gen.GetAccessGroupResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) UpdateAccessGroup(context.Context, gen.UpdateAccessGroupRequestObject) (gen.UpdateAccessGroupResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) ListPermissions(context.Context, gen.ListPermissionsRequestObject) (gen.ListPermissionsResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) ListAuditEvents(context.Context, gen.ListAuditEventsRequestObject) (gen.ListAuditEventsResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) ListProducts(context.Context, gen.ListProductsRequestObject) (gen.ListProductsResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) CreateProduct(context.Context, gen.CreateProductRequestObject) (gen.CreateProductResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) GetProduct(context.Context, gen.GetProductRequestObject) (gen.GetProductResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) UpdateProduct(context.Context, gen.UpdateProductRequestObject) (gen.UpdateProductResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) ListContacts(context.Context, gen.ListContactsRequestObject) (gen.ListContactsResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) CreateContact(context.Context, gen.CreateContactRequestObject) (gen.CreateContactResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) GetContact(context.Context, gen.GetContactRequestObject) (gen.GetContactResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) UpdateContact(context.Context, gen.UpdateContactRequestObject) (gen.UpdateContactResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) ListTaxRules(context.Context, gen.ListTaxRulesRequestObject) (gen.ListTaxRulesResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) CreateTaxRule(context.Context, gen.CreateTaxRuleRequestObject) (gen.CreateTaxRuleResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) GetTaxRule(context.Context, gen.GetTaxRuleRequestObject) (gen.GetTaxRuleResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) UpdateTaxRule(context.Context, gen.UpdateTaxRuleRequestObject) (gen.UpdateTaxRuleResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) ListProductCategories(context.Context, gen.ListProductCategoriesRequestObject) (gen.ListProductCategoriesResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) CreateProductCategory(context.Context, gen.CreateProductCategoryRequestObject) (gen.CreateProductCategoryResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) GetProductCategory(context.Context, gen.GetProductCategoryRequestObject) (gen.GetProductCategoryResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) UpdateProductCategory(context.Context, gen.UpdateProductCategoryRequestObject) (gen.UpdateProductCategoryResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) ListUnits(context.Context, gen.ListUnitsRequestObject) (gen.ListUnitsResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) CreateUnit(context.Context, gen.CreateUnitRequestObject) (gen.CreateUnitResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) GetUnit(context.Context, gen.GetUnitRequestObject) (gen.GetUnitResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) UpdateUnit(context.Context, gen.UpdateUnitRequestObject) (gen.UpdateUnitResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) ListWarehouses(context.Context, gen.ListWarehousesRequestObject) (gen.ListWarehousesResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) CreateWarehouse(context.Context, gen.CreateWarehouseRequestObject) (gen.CreateWarehouseResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) GetWarehouse(context.Context, gen.GetWarehouseRequestObject) (gen.GetWarehouseResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) UpdateWarehouse(context.Context, gen.UpdateWarehouseRequestObject) (gen.UpdateWarehouseResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) ListRacks(context.Context, gen.ListRacksRequestObject) (gen.ListRacksResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) CreateRack(context.Context, gen.CreateRackRequestObject) (gen.CreateRackResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) GetRack(context.Context, gen.GetRackRequestObject) (gen.GetRackResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) UpdateRack(context.Context, gen.UpdateRackRequestObject) (gen.UpdateRackResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) GetCompany(context.Context, gen.GetCompanyRequestObject) (gen.GetCompanyResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) UpdateCompany(context.Context, gen.UpdateCompanyRequestObject) (gen.UpdateCompanyResponseObject, error) {
	return nil, nil
}

func (healthOnlyServer) GetGeneralSettings(context.Context, gen.GetGeneralSettingsRequestObject) (gen.GetGeneralSettingsResponseObject, error) {
	return nil, nil
}
func (healthOnlyServer) UpdateGeneralSettings(context.Context, gen.UpdateGeneralSettingsRequestObject) (gen.UpdateGeneralSettingsResponseObject, error) {
	return nil, nil
}

func (healthOnlyServer) ListGoodsReceipts(context.Context, gen.ListGoodsReceiptsRequestObject) (gen.ListGoodsReceiptsResponseObject, error) {
	return nil, nil
}

func (healthOnlyServer) ReceiveGoods(context.Context, gen.ReceiveGoodsRequestObject) (gen.ReceiveGoodsResponseObject, error) {
	return nil, nil
}

func (healthOnlyServer) PreviewGoodsReceipt(context.Context, gen.PreviewGoodsReceiptRequestObject) (gen.PreviewGoodsReceiptResponseObject, error) {
	return nil, nil
}

func (healthOnlyServer) GetGoodsReceipt(context.Context, gen.GetGoodsReceiptRequestObject) (gen.GetGoodsReceiptResponseObject, error) {
	return nil, nil
}

func (healthOnlyServer) CancelGoodsReceipt(context.Context, gen.CancelGoodsReceiptRequestObject) (gen.CancelGoodsReceiptResponseObject, error) {
	return nil, nil
}

func (healthOnlyServer) PreviewSale(context.Context, gen.PreviewSaleRequestObject) (gen.PreviewSaleResponseObject, error) {
	return nil, nil
}

func (healthOnlyServer) CreateSale(context.Context, gen.CreateSaleRequestObject) (gen.CreateSaleResponseObject, error) {
	return nil, nil
}

func (healthOnlyServer) ListSales(context.Context, gen.ListSalesRequestObject) (gen.ListSalesResponseObject, error) {
	return nil, nil
}

func (healthOnlyServer) GetSale(context.Context, gen.GetSaleRequestObject) (gen.GetSaleResponseObject, error) {
	return nil, nil
}

func TestGetHealth_ReturnsOKStatus(t *testing.T) {
	response, err := NewStrictHandler().GetHealth(context.Background(), gen.GetHealthRequestObject{})
	if err != nil {
		t.Fatalf("GetHealth() error = %v", err)
	}
	health, ok := response.(gen.GetHealth200JSONResponse)
	if !ok {
		t.Fatalf("GetHealth() response = %T, want GetHealth200JSONResponse", response)
	}
	if health.Version != "dev" {
		t.Fatalf("version = %q, want dev", health.Version)
	}
	if health.Status != "ok" {
		t.Fatalf("status = %q, want ok", health.Status)
	}
}

func TestGetHealth_GeneratedRouteReturnsJSON(t *testing.T) {
	mux := nethttp.NewServeMux()
	handler := gen.HandlerFromMux(gen.NewStrictHandler(healthOnlyServer{NewStrictHandler()}, nil), mux)

	req := httptest.NewRequest(nethttp.MethodGet, "/api/v1/health", nil)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)

	if rec.Code != nethttp.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	if got := strings.TrimSpace(rec.Body.String()); got != `{"status":"ok","version":"dev"}` {
		t.Fatalf("body = %q, want %q", got, `{"status":"ok","version":"dev"}`)
	}
}
