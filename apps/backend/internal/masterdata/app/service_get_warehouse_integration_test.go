//go:build integration

package app_test

import (
	"context"
	"testing"

	"github.com/erwana32/apotekerza/internal/masterdata/app"
)

func TestListWarehouses_SearchFilterAndPaging(t *testing.T) {
	ctx := context.Background()
	service, _, actor := newService(t)
	for _, name := range []string{"Gudang Alpha", "Gudang Beta", "Gudang Gamma"} {
		mustWarehouse(t, service, actor, name, nil)
	}
	inactive := mustWarehouse(t, service, actor, "Gudang Lama", nil)
	if _, err := service.UpdateWarehouse(ctx, actor, inactive.ID, app.WarehouseInput{
		Name: inactive.Name, IsActive: false,
	}); err != nil {
		t.Fatalf("deactivate: %v", err)
	}

	names := func(page app.WarehousePage) []string {
		out := make([]string, 0, len(page.Items))
		for _, item := range page.Items {
			out = append(out, item.Name)
		}
		return out
	}

	var walked []string
	cursor := ""
	for pages := 0; pages < 10; pages++ {
		page, err := service.ListWarehouses(ctx, actor.CompanyID, app.ListMastersInput{Limit: 2, Cursor: cursor})
		if err != nil {
			t.Fatalf("page %d: %v", pages, err)
		}
		walked = append(walked, names(page)...)
		if page.NextCursor == nil {
			break
		}
		cursor = *page.NextCursor
	}
	// The migration seeds one default warehouse per company ("Gudang Utama"),
	// so it is part of the list.
	want := []string{"Gudang Alpha", "Gudang Beta", "Gudang Gamma", "Gudang Lama", "Gudang Utama"}
	if len(walked) != len(want) {
		t.Fatalf("walked = %v, want %v", walked, want)
	}
	for i := range want {
		if walked[i] != want[i] {
			t.Fatalf("walked = %v, want %v", walked, want)
		}
	}

	active := true
	page, err := service.ListWarehouses(ctx, actor.CompanyID, app.ListMastersInput{Limit: 50, Search: "gudang a", IsActive: &active})
	if err != nil || len(page.Items) != 1 || page.Items[0].Name != "Gudang Alpha" {
		t.Fatalf("search among active = %v, %v; want Gudang Alpha", names(page), err)
	}
	off := false
	page, _ = service.ListWarehouses(ctx, actor.CompanyID, app.ListMastersInput{Limit: 50, IsActive: &off})
	if len(page.Items) != 1 || page.Items[0].Name != "Gudang Lama" {
		t.Fatalf("inactive = %v, want [Gudang Lama]", names(page))
	}

	_, err = service.ListWarehouses(ctx, actor.CompanyID, app.ListMastersInput{Limit: 5, Cursor: "not-a-cursor"})
	wantCode(t, err, "VALIDATION_FAILED")
}
