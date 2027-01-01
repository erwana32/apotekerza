package httpapi

import (
	"fmt"
	"slices"

	"github.com/google/uuid"
	openapi_types "github.com/oapi-codegen/runtime/types"

	"github.com/erwana32/apotekerza/internal/platform/http/gen"
	"github.com/erwana32/apotekerza/internal/platform/money"
	"github.com/erwana32/apotekerza/internal/purchase/domain"
)

// toGoodsReceipt maps the request. A malformed decimal is a validation error on
// its own field, never a rounding (hard rule 3).
func toGoodsReceipt(body *gen.ReceiveGoodsRequest) (domain.GoodsReceipt, error) {
	receipt := domain.GoodsReceipt{
		SupplierID:      uuid.UUID(body.SupplierId),
		ClientRequestID: uuid.UUID(body.ClientRequestId),
		TaxMode:         domain.TaxMode(body.TaxMode),
		Lines:           make([]domain.ReceiptLine, len(body.Lines)),
	}
	tax, err := parseTaxAmount(body.TaxAmount)
	if err != nil {
		return domain.GoodsReceipt{}, err
	}
	receipt.TaxAmount = tax
	if body.SupplierReference != nil {
		receipt.SupplierReference = *body.SupplierReference
	}
	for i, line := range body.Lines {
		mapped, err := toReceiptLine(i, line.ProductId, line.Quantity, line.UnitPrice,
			line.DiscountType, line.DiscountValue)
		if err != nil {
			return domain.GoodsReceipt{}, err
		}
		mapped.UnitID = uuid.UUID(line.UnitId)
		if line.BatchNumber != nil {
			mapped.BatchNumber = *line.BatchNumber
		}
		if line.ExpiryDate != nil {
			mapped.ExpiryDate = &line.ExpiryDate.Time
		}
		receipt.Lines[i] = mapped
	}
	return receipt, nil
}

func parseTaxAmount(value *string) (*money.Money, error) {
	if value == nil {
		return nil, nil
	}
	tax, err := money.NewMoney(*value)
	if err != nil {
		return nil, domain.ErrValidation("taxAmount", "must be a decimal string")
	}
	return &tax, nil
}

// toReceiptLine maps the priced part of a line, shared by posting and preview.
func toReceiptLine(i int, productID openapi_types.UUID, quantity, unitPrice string,
	discountType *gen.GoodsReceiptDiscountType, discountValue *string) (domain.ReceiptLine, error) {
	fail := func(field string) (domain.ReceiptLine, error) {
		return domain.ReceiptLine{}, domain.ErrValidation(
			fmt.Sprintf("lines[%d].%s", i, field), "must be a decimal string")
	}
	parsedQuantity, err := money.NewQuantity(quantity)
	if err != nil {
		return fail("quantity")
	}
	price, err := money.NewMoney(unitPrice)
	if err != nil {
		return fail("unitPrice")
	}
	line := domain.ReceiptLine{
		ProductID: uuid.UUID(productID), Quantity: parsedQuantity, UnitPrice: price,
		DiscountType: domain.DiscountPercent,
	}
	if discountType != nil {
		line.DiscountType = domain.DiscountType(*discountType)
	}
	if discountValue != nil {
		value, err := money.NewMoney(*discountValue)
		if err != nil {
			return fail("discountValue")
		}
		line.DiscountValue = value.Decimal
	}
	return line, nil
}

func toPricingInput(body *gen.PreviewGoodsReceiptRequest) (domain.GoodsReceipt, error) {
	tax, err := parseTaxAmount(body.TaxAmount)
	if err != nil {
		return domain.GoodsReceipt{}, err
	}
	receipt := domain.GoodsReceipt{
		TaxMode: domain.TaxMode(body.TaxMode), TaxAmount: tax,
		Lines: make([]domain.ReceiptLine, len(body.Lines)),
	}
	for i, line := range body.Lines {
		receipt.Lines[i], err = toReceiptLine(i, line.ProductId, line.Quantity, line.UnitPrice,
			line.DiscountType, line.DiscountValue)
		if err != nil {
			return domain.GoodsReceipt{}, err
		}
	}
	return receipt, nil
}

func toAPIPreview(p domain.Pricing) gen.GoodsReceiptPreview {
	preview := gen.GoodsReceiptPreview{
		SubtotalAmount: p.Total.Sub(p.Tax.Decimal).StringFixed(money.MoneyScale),
		DiscountAmount: p.Discount.StringFixed(money.MoneyScale),
		TaxAmount:      p.Tax.StringFixed(money.MoneyScale),
		TotalAmount:    p.Total.StringFixed(money.MoneyScale),
	}
	// The generated line type is anonymous; growing the slice avoids naming it.
	preview.Lines = slices.Grow(preview.Lines, len(p.Lines))[:len(p.Lines)]
	for i, line := range p.Lines {
		preview.Lines[i].DiscountAmount = line.Discount.StringFixed(money.MoneyScale)
		preview.Lines[i].TaxRatePercent = line.TaxRatePercent.StringFixed(money.MoneyScale)
		preview.Lines[i].TaxAmount = line.Tax.StringFixed(money.MoneyScale)
		preview.Lines[i].TotalAmount = line.Total.StringFixed(money.MoneyScale)
	}
	return preview
}

func toAPIGoodsReceiptSummary(r domain.ReceiptRecord) gen.GoodsReceiptSummary {
	return gen.GoodsReceiptSummary{
		Id: openapi_types.UUID(r.ID), DocumentNumber: r.DocumentNumber,
		Status:      gen.GoodsReceiptSummaryStatus(r.Status),
		ReceiptDate: openapi_types.Date{Time: r.ReceiptDate},
		Supplier: gen.GoodsReceiptSupplier{
			Id: openapi_types.UUID(r.SupplierID), Name: r.SupplierName,
		},
		SupplierReference: r.SupplierReference,
		TotalAmount:       r.TotalAmount.StringFixed(money.MoneyScale),
		CreatedAt:         r.CreatedAt,
		CreatedBy:         toAPIUserRef(r.CreatedBy),
	}
}

func toAPIGoodsReceipt(r domain.ReceiptRecord) gen.GoodsReceipt {
	lines := make([]gen.GoodsReceiptLine, len(r.Lines))
	for i, l := range r.Lines {
		lines[i] = gen.GoodsReceiptLine{
			LineNo: l.LineNo, ProductId: openapi_types.UUID(l.ProductID),
			ProductCode: l.ProductCode, ProductName: l.ProductName,
			UnitId: openapi_types.UUID(l.UnitID), UnitName: l.UnitName,
			ConversionFactor: l.ConversionFactor,
			Quantity:         l.Quantity.StringFixed(money.QuantityScale),
			BaseQuantity:     l.BaseQuantity.StringFixed(money.QuantityScale),
			BaseUnitName:     l.BaseUnitName,
			TotalAmount:      l.TotalAmount.StringFixed(money.MoneyScale),
			BatchNumber:      l.BatchNumber,
			DiscountType:     gen.GoodsReceiptDiscountType(l.DiscountType),
			DiscountValue:    l.DiscountValue.StringFixed(money.MoneyScale),
			DiscountAmount:   l.DiscountAmount.StringFixed(money.MoneyScale),
			TaxRatePercent:   l.TaxRatePercent.StringFixed(money.MoneyScale),
			TaxAmount:        l.TaxAmount.StringFixed(money.MoneyScale),
		}
		if l.UnitPrice != nil {
			price := l.UnitPrice.StringFixed(money.MoneyScale)
			lines[i].UnitPrice = &price
		}
		if l.ExpiryDate != nil {
			lines[i].ExpiryDate = &openapi_types.Date{Time: *l.ExpiryDate}
		}
	}
	summary := toAPIGoodsReceiptSummary(r)
	return gen.GoodsReceipt{
		Id: summary.Id, DocumentNumber: summary.DocumentNumber,
		Status:      gen.GoodsReceiptStatus(r.Status),
		ReceiptDate: summary.ReceiptDate, Supplier: summary.Supplier,
		SupplierReference: summary.SupplierReference, TotalAmount: summary.TotalAmount,
		TaxMode:        gen.GoodsReceiptTaxMode(r.TaxMode),
		SubtotalAmount: r.SubtotalAmount.StringFixed(money.MoneyScale),
		DiscountAmount: r.DiscountAmount.StringFixed(money.MoneyScale),
		TaxAmount:      r.TaxAmount.StringFixed(money.MoneyScale),
		CreatedAt:      summary.CreatedAt, CreatedBy: summary.CreatedBy, Lines: lines,
	}
}

func toAPIUserRef(ref *domain.UserRef) *gen.UserRef {
	if ref == nil {
		return nil
	}
	return &gen.UserRef{Id: openapi_types.UUID(ref.ID), DisplayName: ref.DisplayName}
}
