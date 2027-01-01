package httpapi

import (
	"github.com/erwana32/apotekerza/internal/masterdata/app"
	"github.com/erwana32/apotekerza/internal/platform/http/gen"
)

func toAPIGeneralSettings(settings app.GeneralSettings) gen.GeneralSettings {
	return gen.GeneralSettings{
		DefaultTaxRuleId:       settings.DefaultTaxRuleID,
		BlockReceiptNearExpiry: settings.BlockReceiptNearExpiry,
		ReceiptMinExpiryMonths: settings.ReceiptMinExpiryMonths,
		BlockSaleNearExpiry:    settings.BlockSaleNearExpiry,
		SaleMinExpiryMonths:    settings.SaleMinExpiryMonths,
	}
}
