//go:build integration

package main

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/identity"
	identityapp "github.com/erwana32/apotekerza/internal/identity/app"
	"github.com/erwana32/apotekerza/internal/masterdata"
	masterdataapp "github.com/erwana32/apotekerza/internal/masterdata/app"
	"github.com/erwana32/apotekerza/internal/platform/clock"
	"github.com/erwana32/apotekerza/internal/platform/http/gen"
	"github.com/erwana32/apotekerza/internal/platform/ids"
	"github.com/erwana32/apotekerza/internal/platform/testutil"
	"github.com/erwana32/apotekerza/internal/pos"
	"github.com/erwana32/apotekerza/internal/purchase"
)

func TestMain(m *testing.M) { os.Exit(testutil.RunMain(m)) }

// api is the wired server, as main builds it.
type api struct {
	t       *testing.T
	handler http.Handler
}

// call sends one request and returns the status and the decoded body.
func (a api) call(method, path, cookie, body string) (int, map[string]any) {
	a.t.Helper()
	request := httptest.NewRequest(method, path, strings.NewReader(body))
	request.Header.Set("Content-Type", "application/json")
	request.Header.Set("Cookie", cookie)
	recorder := httptest.NewRecorder()
	a.handler.ServeHTTP(recorder, request)
	decoded := map[string]any{}
	if recorder.Body.Len() > 0 {
		if err := json.Unmarshal(recorder.Body.Bytes(), &decoded); err != nil {
			a.t.Fatalf("%s %s: body %q: %v", method, path, recorder.Body, err)
		}
	}
	return recorder.Code, decoded
}

func TestGoodsReceipts_ThroughTheAPI(t *testing.T) {
	ctx := context.Background()
	pool := testutil.NewDatabase(t)
	service := identityapp.NewService(pool, identityapp.NewPermissionRegistry(), clock.System())
	identityModule := identity.New(service)
	mux := http.NewServeMux()
	gen.HandlerFromMux(newStrictAPI(identityModule,
		masterdata.New(masterdataapp.NewService(pool, masterdataAudit{identity: identityModule})),
		purchase.New(pool, purchaseAudit{identity: identityModule}, clock.System()),
		pos.New(pool, posAudit{identity: identityModule}, clock.System())), mux)
	a := api{t: t, handler: mux}

	// A user of the built-in Administrator group, and one who may only read.
	reader, err := service.CreateAccessGroup(ctx, nil, identityapp.CreateAccessGroupInput{
		Name: "Pembaca Uji", Permissions: []string{"purchase.receipt.read"},
	})
	if err != nil {
		t.Fatalf("create group: %v", err)
	}
	signIn := func(username string, group uuid.UUID) string {
		t.Helper()
		const password = "kata-sandi-uji"
		if _, err := service.CreateUser(ctx, nil, identityapp.CreateUserInput{
			CompanyID: ids.DefaultCompanyID, Username: username, DisplayName: "Petugas Uji",
			Password: password, GroupIDs: []uuid.UUID{group},
		}); err != nil {
			t.Fatalf("create user: %v", err)
		}
		request := httptest.NewRequest(http.MethodPost, "/api/v1/id/login",
			strings.NewReader(fmt.Sprintf(`{"username":%q,"password":%q}`, username, password)))
		request.Header.Set("Content-Type", "application/json")
		recorder := httptest.NewRecorder()
		a.handler.ServeHTTP(recorder, request)
		cookies := recorder.Result().Cookies()
		if len(cookies) == 0 {
			t.Fatalf("login %s: %d %s", username, recorder.Code, recorder.Body)
		}
		return cookies[0].Name + "=" + cookies[0].Value
	}
	admin := signIn("admin.uji", uuid.MustParse("0193b7a0-0000-7000-8000-000000000001"))
	readOnly := signIn("baca.uji", reader.ID)

	supplier, product, unit := uuid.New(), uuid.New(), uuid.New()
	for _, statement := range []struct {
		sql  string
		args []any
	}{
		{`INSERT INTO ms_contacts (id, name, is_supplier) VALUES ($1, 'PBF Contoh', true)`, []any{supplier}},
		{`INSERT INTO ms_units (id, company_id, name) VALUES ($1, $2, 'Dus Uji')`, []any{unit, ids.DefaultCompanyID}},
		{`INSERT INTO ms_products (id, code, name, product_type, drug_class)
			VALUES ($1, 'OBT-0600', 'Obat Uji', 'drug', 'otc')`, []any{product}},
		{`INSERT INTO ms_product_units (id, product_id, unit_id, conversion_factor, selling_price_amount)
			VALUES (gen_random_uuid(), $1, $2, 1, 0)`, []any{product, unit}},
	} {
		if _, err := pool.Exec(ctx, statement.sql, statement.args...); err != nil {
			t.Fatalf("seed: %v", err)
		}
	}

	const path = "/api/v1/purchase/goods-receipts"
	expiry := time.Now().AddDate(2, 0, 0).Format(time.DateOnly)
	body := func(request uuid.UUID, batch string) string {
		return fmt.Sprintf(`{"clientRequestId":%q,"supplierId":%q,"supplierReference":"SJ-9",
			"taxMode":"excluded","paymentMethod":"credit","termDays":30,"lines":[{"productId":%q,"unitId":%q,"quantity":"3","unitPrice":"333.50",
			"batchNumber":%q,"expiryDate":%q}]}`, request, supplier, product, unit, batch, expiry)
	}
	wantError := func(status int, got map[string]any, wantStatus int, code string) {
		t.Helper()
		if status != wantStatus || got["code"] != code {
			t.Errorf("= %d %v, want %d %s", status, got, wantStatus, code)
		}
	}

	status, got := a.call(http.MethodPost, path, readOnly, body(uuid.New(), "B-1"))
	wantError(status, got, http.StatusForbidden, "PERMISSION_DENIED")
	status, got = a.call(http.MethodGet, path, "", "")
	wantError(status, got, http.StatusUnauthorized, "SESSION_EXPIRED")
	status, got = a.call(http.MethodPost, path, admin, body(uuid.New(), ""))
	wantError(status, got, http.StatusUnprocessableEntity, "BATCH_REQUIRED")
	if details, _ := got["details"].(map[string]any); details["field"] != "lines[0].batchNumber" {
		t.Errorf("details = %v, want the batch number of the first line", got["details"])
	}

	preview := fmt.Sprintf(`{"taxMode":"excluded","lines":[{"productId":%q,"quantity":"3","unitPrice":"333.50",
		"discountType":"amount","discountValue":"0.50"}]}`, product)
	status, got = a.call(http.MethodPost, path+"/preview", admin, preview)
	if status != http.StatusOK || got["totalAmount"] != "1000.00" || got["subtotalAmount"] != "1000.00" {
		t.Errorf("preview = %d %v", status, got)
	}
	status, got = a.call(http.MethodPost, path+"/preview", readOnly, preview)
	wantError(status, got, http.StatusForbidden, "PERMISSION_DENIED")

	request := uuid.New()
	status, created := a.call(http.MethodPost, path, admin, body(request, "B-1"))
	if status != http.StatusCreated || created["totalAmount"] != "1000.50" {
		t.Fatalf("receive = %d %v, want 201", status, created)
	}
	status, again := a.call(http.MethodPost, path, admin, body(request, "B-1"))
	if status != http.StatusOK || again["id"] != created["id"] {
		t.Errorf("repeat = %d %v, want 200 with the same receipt", status, again)
	}

	status, detail := a.call(http.MethodGet, path+"/"+created["id"].(string), readOnly, "")
	if status != http.StatusOK {
		t.Fatalf("get = %d %v", status, detail)
	}
	line := detail["lines"].([]any)[0].(map[string]any)
	for field, want := range map[string]any{
		"productCode": "OBT-0600", "unitName": "Dus Uji", "baseUnitName": "Dus Uji",
		"quantity": "3.0000", "baseQuantity": "3.0000", "unitPrice": "333.50", "batchNumber": "B-1", "expiryDate": expiry,
	} {
		if line[field] != want {
			t.Errorf("line %s = %v, want %v", field, line[field], want)
		}
	}
	if by, _ := detail["createdBy"].(map[string]any); by["displayName"] != "Petugas Uji" {
		t.Errorf("createdBy = %v", detail["createdBy"])
	}
	status, got = a.call(http.MethodGet, path+"/"+uuid.NewString(), admin, "")
	wantError(status, got, http.StatusNotFound, "GOODS_RECEIPT_NOT_FOUND")

	if status, _ := a.call(http.MethodPost, path, admin, body(uuid.New(), "B-2")); status != http.StatusCreated {
		t.Fatalf("second receipt = %d", status)
	}
	list := func(query string) ([]any, string) {
		t.Helper()
		status, page := a.call(http.MethodGet, path+query, readOnly, "")
		if status != http.StatusOK {
			t.Fatalf("list %s = %d %v", query, status, page)
		}
		next, _ := page["nextCursor"].(string)
		return page["items"].([]any), next
	}
	first, cursor := list("?limit=1")
	second, end := list("?limit=1&cursor=" + cursor)
	if len(first) != 1 || len(second) != 1 || end != "" || second[0].(map[string]any)["id"] != created["id"] {
		t.Errorf("pages = %v then %v (next %q), want newest first and then the end", first, second, end)
	}
	for query, want := range map[string]int{
		"?search=pbf%20contoh": 2, "?search=sj-9": 2, "?search=00002": 1, "?search=tidak-ada": 0,
		"?supplierId=" + supplier.String(): 2, "?supplierId=" + uuid.NewString(): 0,
	} {
		if items, _ := list(query); len(items) != want {
			t.Errorf("list %s = %d items, want %d", query, len(items), want)
		}
	}
	status, got = a.call(http.MethodGet, path+"?cursor=rusak!", admin, "")
	wantError(status, got, http.StatusUnprocessableEntity, "VALIDATION_FAILED")

	cancel := path + "/" + created["id"].(string) + "/cancel"
	status, got = a.call(http.MethodPost, cancel, readOnly, `{"reason":"Salah input"}`)
	wantError(status, got, http.StatusForbidden, "PERMISSION_DENIED")
	status, got = a.call(http.MethodPost, cancel, admin, `{"reason":"  "}`)
	wantError(status, got, http.StatusUnprocessableEntity, "VALIDATION_FAILED")
	status, cancelled := a.call(http.MethodPost, cancel, admin, `{"reason":"Salah input"}`)
	by, _ := cancelled["cancelledBy"].(map[string]any)
	if status != http.StatusOK || cancelled["status"] != "cancelled" || cancelled["cancelReason"] != "Salah input" ||
		cancelled["cancelledAt"] == nil || by["displayName"] != "Petugas Uji" || cancelled["totalAmount"] != "1000.50" {
		t.Errorf("cancel = %d %v", status, cancelled)
	}
	status, got = a.call(http.MethodPost, cancel, admin, `{"reason":"Lagi"}`)
	wantError(status, got, http.StatusConflict, "GOODS_RECEIPT_ALREADY_CANCELLED")
	items, _ := list("?search=00001")
	if item := items[0].(map[string]any); item["status"] != "cancelled" || item["cancelReason"] != "Salah input" {
		t.Errorf("listed = %v, want it cancelled with its reason", item)
	}

	// A sale through the API: 2 of the second receipt's 3 are sold at 0, so give
	// the unit a price first.
	if _, err := pool.Exec(ctx, `UPDATE ms_product_units SET selling_price_amount = 500`); err != nil {
		t.Fatalf("price: %v", err)
	}
	const sales = "/api/v1/pos/sales"
	lines := fmt.Sprintf(`[{"productId":%q,"unitId":%q,"quantity":"2"}]`, product, unit)
	status, got = a.call(http.MethodPost, sales+"/preview", readOnly, `{"lines":`+lines+`}`)
	wantError(status, got, http.StatusForbidden, "PERMISSION_DENIED")
	status, preview2 := a.call(http.MethodPost, sales+"/preview", admin, `{"lines":`+lines+`}`)
	if status != http.StatusOK || preview2["totalAmount"] != "1000.00" {
		t.Errorf("sale preview = %d %v", status, preview2)
	}
	saleBody := fmt.Sprintf(`{"clientRequestId":%q,"clientCreatedAt":"2027-01-02T03:00:00Z","lines":%s,
		"tenderedAmount":"2000","expectedTotalAmount":"1000"}`, uuid.New(), lines)
	status, got = a.call(http.MethodPost, sales, readOnly, saleBody)
	wantError(status, got, http.StatusForbidden, "PERMISSION_DENIED")
	status, sold := a.call(http.MethodPost, sales, admin, saleBody)
	seller, _ := sold["createdBy"].(map[string]any)
	if status != http.StatusCreated || sold["changeAmount"] != "1000.00" || seller["displayName"] != "Petugas Uji" {
		t.Fatalf("sale = %d %v", status, sold)
	}
	status, replay := a.call(http.MethodPost, sales, admin, saleBody)
	if status != http.StatusOK || replay["id"] != sold["id"] {
		t.Errorf("repeat = %d %v, want 200 with the same sale", status, replay)
	}

	// Reading sales is its own permission, and cost is in neither answer.
	status, got = a.call(http.MethodGet, sales, readOnly, "")
	wantError(status, got, http.StatusForbidden, "PERMISSION_DENIED")
	status, one := a.call(http.MethodGet, sales+"/"+sold["id"].(string), admin, "")
	saleLines, _ := one["lines"].([]any)
	if status != http.StatusOK || len(saleLines) != 1 || one["totalAmount"] != "1000.00" {
		t.Fatalf("get sale = %d %v", status, one)
	}
	if _, shown := saleLines[0].(map[string]any)["costAmount"]; shown {
		t.Errorf("a sale line shows its cost: %v", saleLines[0])
	}
	status, got = a.call(http.MethodGet, sales+"/"+uuid.NewString(), admin, "")
	wantError(status, got, http.StatusNotFound, "SALE_NOT_FOUND")

	nextBody := fmt.Sprintf(`{"clientRequestId":%q,%s`, uuid.New(), saleBody[strings.Index(saleBody, `"clientCreatedAt"`):])
	nextBody = strings.ReplaceAll(strings.ReplaceAll(nextBody, `"quantity":"2"`, `"quantity":"1"`),
		`"expectedTotalAmount":"1000"`, `"expectedTotalAmount":"500"`)
	if status, got := a.call(http.MethodPost, sales, admin, nextBody); status != http.StatusCreated {
		t.Fatalf("second sale = %d %v", status, got)
	}
	page := func(query string) ([]any, string) {
		t.Helper()
		status, body := a.call(http.MethodGet, sales+query, admin, "")
		if status != http.StatusOK {
			t.Fatalf("list %s = %d %v", query, status, body)
		}
		next, _ := body["nextCursor"].(string)
		return body["items"].([]any), next
	}
	newest, cursor := page("?limit=1")
	older, end := page("?limit=1&cursor=" + cursor)
	if len(newest) != 1 || len(older) != 1 || end != "" || older[0].(map[string]any)["id"] != sold["id"] ||
		newest[0].(map[string]any)["totalAmount"] != "500.00" {
		t.Errorf("pages = %v then %v (next %q), want newest first", newest, older, end)
	}
	for query, want := range map[string]int{"?search=pj/": 2, "?search=00002": 1, "?search=tidak-ada": 0} {
		if items, _ := page(query); len(items) != want {
			t.Errorf("list %s = %d items, want %d", query, len(items), want)
		}
	}
	status, got = a.call(http.MethodGet, sales+"?cursor=rusak!", admin, "")
	wantError(status, got, http.StatusUnprocessableEntity, "VALIDATION_FAILED")
}
