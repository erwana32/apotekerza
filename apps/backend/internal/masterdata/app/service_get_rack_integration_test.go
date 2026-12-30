//go:build integration

package app_test

import (
	"context"
	"testing"

	"github.com/erwana32/apotekerza/internal/masterdata/app"
)

func TestListRacks_SearchFilterAndPaging(t *testing.T) {
	ctx := context.Background()
	service, _, actor := newService(t)
	for _, name := range []string{"Rak A1", "Rak A2", "Rak B1"} {
		mustRack(t, service, actor, name)
	}
	inactive := mustRack(t, service, actor, "Rak Lama")
	if _, err := service.UpdateRack(ctx, actor, inactive.ID, app.MasterInput{Name: inactive.Name, IsActive: false}); err != nil {
		t.Fatalf("deactivate: %v", err)
	}

	names := func(page app.RackPage) []string {
		out := make([]string, 0, len(page.Items))
		for _, item := range page.Items {
			out = append(out, item.Name)
		}
		return out
	}

	var walked []string
	cursor := ""
	for pages := 0; pages < 10; pages++ {
		page, err := service.ListRacks(ctx, actor.CompanyID, app.ListMastersInput{Limit: 2, Cursor: cursor})
		if err != nil {
			t.Fatalf("page %d: %v", pages, err)
		}
		walked = append(walked, names(page)...)
		if page.NextCursor == nil {
			break
		}
		cursor = *page.NextCursor
	}
	want := []string{"Rak A1", "Rak A2", "Rak B1", "Rak Lama"}
	if len(walked) != len(want) {
		t.Fatalf("walked = %v, want %v", walked, want)
	}
	for i := range want {
		if walked[i] != want[i] {
			t.Fatalf("walked = %v, want %v", walked, want)
		}
	}

	active := true
	page, err := service.ListRacks(ctx, actor.CompanyID, app.ListMastersInput{Limit: 50, Search: "rak a", IsActive: &active})
	if err != nil || len(page.Items) != 2 {
		t.Fatalf("search among active = %v, %v; want two", names(page), err)
	}
	off := false
	page, _ = service.ListRacks(ctx, actor.CompanyID, app.ListMastersInput{Limit: 50, IsActive: &off})
	if len(page.Items) != 1 || page.Items[0].Name != "Rak Lama" {
		t.Fatalf("inactive = %v, want [Rak Lama]", names(page))
	}

	_, err = service.ListRacks(ctx, actor.CompanyID, app.ListMastersInput{Limit: 5, Cursor: "not-a-cursor"})
	wantCode(t, err, "VALIDATION_FAILED")
}
