//go:build integration

package httpapi

import (
	"context"
	"testing"

	"github.com/erwana32/apotekerza/internal/identity"
	"github.com/erwana32/apotekerza/internal/platform/http/gen"
)

func TestGeneralSettings_HandlersSaveAndResetForTheSessionCompany(t *testing.T) {
	h, _, session := newHandler(t)
	ctx := identity.WithSession(context.Background(), session)
	read := func() gen.GeneralSettings {
		response, err := h.GetGeneralSettings(ctx, gen.GetGeneralSettingsRequestObject{})
		if err != nil {
			t.Fatalf("get: %v", err)
		}
		return gen.GeneralSettings(response.(gen.GetGeneralSettings200JSONResponse))
	}
	if got := read(); got.BlockReceiptNearExpiry || got.BlockSaleNearExpiry || got.SaleMinExpiryMonths != 3 {
		t.Fatalf("before any save = %+v", got)
	}
	want := gen.UpdateGeneralSettingsRequest{BlockSaleNearExpiry: true, ReceiptMinExpiryMonths: 6, SaleMinExpiryMonths: 1}
	if _, err := h.UpdateGeneralSettings(ctx, gen.UpdateGeneralSettingsRequestObject{Body: &want}); err != nil {
		t.Fatalf("save: %v", err)
	}
	if got := read(); gen.UpdateGeneralSettingsRequest(got) != want {
		t.Fatalf("after save = %+v, want %+v", got, want)
	}
}
