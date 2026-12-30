//go:build integration

package httpapi

import (
	"context"
	"testing"

	"github.com/google/uuid"
	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/erwana32/apotekerza/internal/identity"
	"github.com/erwana32/apotekerza/internal/platform/http/gen"
)

func TestWarehouse_CreateGetUpdateListThroughTheHandler(t *testing.T) {
	h, _, session := newHandler(t)
	ctx := identity.WithSession(context.Background(), session)

	response, err := h.CreateWarehouse(ctx, gen.CreateWarehouseRequestObject{
		Body: &gen.CreateWarehouseRequest{Name: "  Gudang Uji  ", HeadName: ptr("Budi Santoso")},
	})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	created := response.(gen.CreateWarehouse201JSONResponse)
	if created.Name != "Gudang Uji" {
		t.Fatalf("created = %+v, want the trimmed name", created)
	}
	if created.HeadName == nil || *created.HeadName != "Budi Santoso" {
		t.Fatalf("head = %v, want Budi Santoso", created.HeadName)
	}
	if !created.IsActive {
		t.Fatalf("created = %+v, want active", created)
	}
	// The API never sets the default (decided 2026-12-05).
	if created.IsDefault {
		t.Fatalf("created = %+v, want not the default", created)
	}
	if created.CreatedBy == nil || created.CreatedBy.DisplayName != session.DisplayName {
		t.Fatalf("createdBy = %+v, want the session user", created.CreatedBy)
	}

	_, err = h.CreateWarehouse(ctx, gen.CreateWarehouseRequestObject{
		Body: &gen.CreateWarehouseRequest{Name: "GUDANG UJI"},
	})
	wantAPICode(t, err, "WAREHOUSE_NAME_TAKEN")
	_, err = h.CreateWarehouse(ctx, gen.CreateWarehouseRequestObject{})
	wantAPICode(t, err, "VALIDATION_FAILED")

	got, err := h.GetWarehouse(ctx, gen.GetWarehouseRequestObject{WarehouseId: created.Id})
	if err != nil || got.(gen.GetWarehouse200JSONResponse).Name != "Gudang Uji" {
		t.Fatalf("get = %+v, %v", got, err)
	}
	_, err = h.GetWarehouse(ctx, gen.GetWarehouseRequestObject{WarehouseId: openapi_types.UUID(uuid.New())})
	wantAPICode(t, err, "WAREHOUSE_NOT_FOUND")

	updated, err := h.UpdateWarehouse(ctx, gen.UpdateWarehouseRequestObject{
		WarehouseId: created.Id,
		Body:        &gen.UpdateWarehouseRequest{Name: "Gudang Uji", HeadName: nil, IsActive: false},
	})
	if err != nil {
		t.Fatalf("update: %v", err)
	}
	if u := updated.(gen.UpdateWarehouse200JSONResponse); u.IsActive {
		t.Fatalf("updated = %+v, want inactive", u)
	}

	list, err := h.ListWarehouses(ctx, gen.ListWarehousesRequestObject{
		Params: gen.ListWarehousesParams{Search: ptr("uji")},
	})
	if err != nil {
		t.Fatalf("list: %v", err)
	}
	page := list.(gen.ListWarehouses200JSONResponse)
	if len(page.Items) != 1 || page.Items[0].Name != "Gudang Uji" {
		t.Fatalf("list = %+v, want the one match", page)
	}
}
