package httpapi

import (
	"fmt"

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
		Lines:           make([]domain.ReceiptLine, len(body.Lines)),
	}
	if body.SupplierReference != nil {
		receipt.SupplierReference = *body.SupplierReference
	}
	for i, line := range body.Lines {
		quantity, err := money.NewQuantity(line.Quantity)
		if err != nil {
			return domain.GoodsReceipt{}, domain.ErrValidation(
				fmt.Sprintf("lines[%d].quantity", i), "must be a decimal string")
		}
		total, err := money.NewMoney(line.TotalAmount)
		if err != nil {
			return domain.GoodsReceipt{}, domain.ErrValidation(
				fmt.Sprintf("lines[%d].totalAmount", i), "must be a decimal string")
		}
		mapped := domain.ReceiptLine{
			ProductID: uuid.UUID(line.ProductId), UnitID: uuid.UUID(line.UnitId),
			Quantity: quantity, TotalAmount: total,
		}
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
		CreatedAt: summary.CreatedAt, CreatedBy: summary.CreatedBy, Lines: lines,
	}
}

func toAPIUserRef(ref *domain.UserRef) *gen.UserRef {
	if ref == nil {
		return nil
	}
	return &gen.UserRef{Id: openapi_types.UUID(ref.ID), DisplayName: ref.DisplayName}
}
