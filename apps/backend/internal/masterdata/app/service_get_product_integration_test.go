//go:build integration

package app_test

import (
	"context"
	"errors"
	"slices"
	"testing"

	"github.com/erwana32/apotekerza/internal/masterdata/app"
	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/platform/money"
)

func amount(t *testing.T, value string) *money.Money {
	t.Helper()
	parsed, err := money.NewMoney(value)
	if err != nil {
		t.Fatalf("money %s: %v", value, err)
	}
	return &parsed
}

// listAll pages through the list two rows at a time and returns the SKUs.
func listAll(t *testing.T, service *app.Service, in app.ListProductsInput) []string {
	t.Helper()
	in.Limit = 2
	var codes []string
	for {
		page, err := service.ListProducts(context.Background(), in)
		if err != nil {
			t.Fatalf("list %+v: %v", in, err)
		}
		for _, product := range page.Items {
			codes = append(codes, product.Code)
		}
		if page.NextCursor == nil || len(codes) > 20 {
			return codes
		}
		in.Cursor = *page.NextCursor
	}
}

// pricedProducts creates five products; three share a selling price, so a page
// boundary falls inside a tie.
func pricedProducts(t *testing.T) *app.Service {
	t.Helper()
	service, _, actor := newService(t)
	for _, p := range []struct{ code, name, price, cost string }{
		{"OBT-0001", "cetirizin", "500", "300"},
		{"OBT-0002", "Amoksisilin", "900", "700"},
		{"OBT-0003", "Zinc", "500", "100"},
		{"OBT-0004", "bromheksin", "100", "50"},
		{"OBT-0005", "Domperidon", "500", "200"},
	} {
		in := productInput(t, p.code)
		in.Name = p.name
		in.ReferenceCost = *amount(t, p.cost)
		for i := range in.Units {
			if in.Units[i].ConversionFactor == 1 {
				in.Units[i].SellingPrice = *amount(t, p.price)
			}
		}
		if _, err := service.CreateProduct(context.Background(), actor, in); err != nil {
			t.Fatalf("create %s: %v", p.code, err)
		}
	}
	return service
}

func TestListProducts_SortsAcrossPagesWithoutSkippingOrRepeating(t *testing.T) {
	service := pricedProducts(t)
	for _, c := range []struct {
		sort       app.ProductSort
		descending bool
		want       []string
	}{
		{"", false, []string{"0001", "0002", "0003", "0004", "0005"}},
		{app.SortByCode, true, []string{"0005", "0004", "0003", "0002", "0001"}},
		{app.SortByName, false, []string{"0002", "0004", "0001", "0005", "0003"}},
		{app.SortByName, true, []string{"0003", "0005", "0001", "0004", "0002"}},
		{app.SortBySellingPrice, false, []string{"0004", "0001", "0003", "0005", "0002"}},
		{app.SortBySellingPrice, true, []string{"0002", "0005", "0003", "0001", "0004"}},
		{app.SortByReferenceCost, false, []string{"0004", "0003", "0005", "0001", "0002"}},
		{app.SortByReferenceCost, true, []string{"0002", "0001", "0005", "0003", "0004"}},
	} {
		want := make([]string, len(c.want))
		for i, suffix := range c.want {
			want[i] = "OBT-" + suffix
		}
		got := listAll(t, service, app.ListProductsInput{Sort: c.sort, Descending: c.descending})
		if !slices.Equal(got, want) {
			t.Errorf("sort %q desc=%v = %v, want %v", c.sort, c.descending, got, want)
		}
	}
}

func TestListProducts_FiltersByPriceRangeInclusive(t *testing.T) {
	service := pricedProducts(t)
	got := listAll(t, service, app.ListProductsInput{
		MinSellingPrice: amount(t, "500"), MaxSellingPrice: amount(t, "500"),
	})
	if want := []string{"OBT-0001", "OBT-0003", "OBT-0005"}; !slices.Equal(got, want) {
		t.Errorf("selling price 500 = %v, want %v", got, want)
	}
	got = listAll(t, service, app.ListProductsInput{
		MinReferenceCost: amount(t, "100"), MaxReferenceCost: amount(t, "300"),
		Sort: app.SortByReferenceCost,
	})
	if want := []string{"OBT-0003", "OBT-0005", "OBT-0001"}; !slices.Equal(got, want) {
		t.Errorf("cost 100..300 = %v, want %v", got, want)
	}
}

func TestListProducts_RejectsBadSortRangeAndCursor(t *testing.T) {
	service := pricedProducts(t)
	page, err := service.ListProducts(context.Background(), app.ListProductsInput{Limit: 2, Sort: app.SortByName})
	if err != nil || page.NextCursor == nil {
		t.Fatalf("first page: %+v, %v", page, err)
	}
	for name, in := range map[string]app.ListProductsInput{
		"unknown sort":            {Limit: 2, Sort: "stock"},
		"inverted range":          {Limit: 2, MinSellingPrice: amount(t, "2"), MaxSellingPrice: amount(t, "1")},
		"inverted cost range":     {Limit: 2, MinReferenceCost: amount(t, "2"), MaxReferenceCost: amount(t, "1")},
		"cursor of another sort":  {Limit: 2, Sort: app.SortBySellingPrice, Cursor: *page.NextCursor},
		"cursor of another order": {Limit: 2, Sort: app.SortByName, Descending: true, Cursor: *page.NextCursor},
		"cursor that is not ours": {Limit: 2, Cursor: "bm90LWpzb24"},
	} {
		_, err := service.ListProducts(context.Background(), in)
		var domainErr *domain.Error
		if !errors.As(err, &domainErr) || domainErr.Code() != "VALIDATION_FAILED" {
			t.Errorf("%s: error = %v, want VALIDATION_FAILED", name, err)
		}
	}
}
