package httpapi

import (
	"fmt"

	"github.com/google/uuid"
	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/erwana32/apotekerza/internal/platform/http/gen"
	"github.com/erwana32/apotekerza/internal/platform/money"
	"github.com/erwana32/apotekerza/internal/pos/app"
	"github.com/erwana32/apotekerza/internal/pos/domain"
)

// toLineInputs maps the lines. A malformed decimal is a validation error on its
// own field, never a rounding (hard rule 3).
func toLineInputs(lines []gen.SaleLineInput) ([]domain.LineInput, error) {
	if len(lines) == 0 || len(lines) > domain.MaxSaleLines {
		return nil, domain.ErrValidation("lines", fmt.Sprintf("must have 1 to %d lines", domain.MaxSaleLines))
	}
	inputs := make([]domain.LineInput, len(lines))
	for i, line := range lines {
		quantity, err := money.NewQuantity(line.Quantity)
		if err != nil {
			return nil, domain.ErrValidation(fmt.Sprintf("lines[%d].quantity", i), "must be a decimal string")
		}
		inputs[i] = domain.LineInput{
			ProductID: uuid.UUID(line.ProductId), UnitID: uuid.UUID(line.UnitId), Quantity: quantity,
		}
	}
	return inputs, nil
}

func toNewSale(body *gen.CreateSaleRequest) (domain.NewSale, error) {
	lines, err := toLineInputs(body.Lines)
	if err != nil {
		return domain.NewSale{}, err
	}
	tendered, err := money.NewMoney(body.TenderedAmount)
	if err != nil {
		return domain.NewSale{}, domain.ErrValidation("tenderedAmount", "must be a decimal string")
	}
	expected, err := money.NewMoney(body.ExpectedTotalAmount)
	if err != nil {
		return domain.NewSale{}, domain.ErrValidation("expectedTotalAmount", "must be a decimal string")
	}
	if uuid.UUID(body.ClientRequestId) == uuid.Nil {
		return domain.NewSale{}, domain.ErrValidation("clientRequestId", "is required")
	}
	if body.ClientCreatedAt.IsZero() {
		return domain.NewSale{}, domain.ErrValidation("clientCreatedAt", "is required")
	}
	return domain.NewSale{
		ClientRequestID: uuid.UUID(body.ClientRequestId), ClientCreatedAt: body.ClientCreatedAt,
		Lines: lines, Tendered: tendered, ExpectedTotal: expected,
	}, nil
}

func toAPIPreview(p app.Preview) gen.SalePreview {
	lines := make([]gen.SalePreviewLine, len(p.Lines))
	for i, l := range p.Lines {
		lines[i] = gen.SalePreviewLine{
			ProductId: openapi_types.UUID(l.ProductID), UnitId: openapi_types.UUID(l.UnitID),
			UnitPrice:         l.UnitPrice.StringFixed(money.MoneyScale),
			TotalAmount:       l.Total.StringFixed(money.MoneyScale),
			ConversionFactor:  l.ConversionFactor,
			AvailableQuantity: l.Available.StringFixed(money.QuantityScale),
			BaseUnitName:      l.BaseUnitName,
		}
		if l.Blocked != "" {
			reason := gen.SalePreviewLineBlockedReason(l.Blocked)
			lines[i].BlockedReason = &reason
		}
	}
	return gen.SalePreview{Lines: lines, TotalAmount: p.Total.StringFixed(money.MoneyScale)}
}

func toAPISale(r domain.SaleRecord) gen.Sale {
	lines := make([]gen.SaleLine, len(r.Lines))
	for i, l := range r.Lines {
		lines[i] = gen.SaleLine{
			LineNo: l.LineNo, ProductId: openapi_types.UUID(l.ProductID),
			ProductCode: l.ProductCode, ProductName: l.ProductName,
			UnitId: openapi_types.UUID(l.UnitID), UnitName: l.UnitName,
			ConversionFactor: l.ConversionFactor,
			Quantity:         l.Quantity.StringFixed(money.QuantityScale),
			BaseQuantity:     l.BaseQuantity.StringFixed(money.QuantityScale),
			UnitPrice:        l.UnitPrice.StringFixed(money.MoneyScale),
			SubtotalAmount:   l.Subtotal.StringFixed(money.MoneyScale),
			TaxAmount:        l.Tax.StringFixed(money.MoneyScale),
			TotalAmount:      l.Total.StringFixed(money.MoneyScale),
		}
	}
	sale := gen.Sale{
		Id: openapi_types.UUID(r.ID), DocumentNumber: r.DocumentNumber, Status: gen.SaleStatus(r.Status),
		SaleDate: openapi_types.Date{Time: r.SaleDate}, CreatedAt: r.CreatedAt, Lines: lines,
		SubtotalAmount: r.Subtotal.StringFixed(money.MoneyScale),
		TaxAmount:      r.Tax.StringFixed(money.MoneyScale),
		TotalAmount:    r.Total.StringFixed(money.MoneyScale),
		TenderedAmount: r.Tendered.StringFixed(money.MoneyScale),
		ChangeAmount:   r.Change.StringFixed(money.MoneyScale),
	}
	if r.CreatedBy != nil {
		sale.CreatedBy = &gen.UserRef{Id: openapi_types.UUID(r.CreatedBy.ID), DisplayName: r.CreatedBy.DisplayName}
	}
	return sale
}

func toAPISaleSummary(r domain.SaleRecord) gen.SaleSummary {
	summary := gen.SaleSummary{
		Id: openapi_types.UUID(r.ID), DocumentNumber: r.DocumentNumber, Status: gen.SaleSummaryStatus(r.Status),
		SaleDate: openapi_types.Date{Time: r.SaleDate}, CreatedAt: r.CreatedAt,
		TotalAmount: r.Total.StringFixed(money.MoneyScale),
	}
	if r.CreatedBy != nil {
		summary.CreatedBy = &gen.UserRef{Id: openapi_types.UUID(r.CreatedBy.ID), DisplayName: r.CreatedBy.DisplayName}
	}
	return summary
}
