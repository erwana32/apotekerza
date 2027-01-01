// Package store is the data access of the purchase module.
package store

import (
	"context"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/shopspring/decimal"

	"github.com/erwana32/apotekerza/internal/platform/money"
	"github.com/erwana32/apotekerza/internal/purchase/domain"
	"github.com/erwana32/apotekerza/internal/purchase/store/gen"
)

// requestIDKey is the unique constraint that stops a repeated request.
const requestIDKey = "purchase_goods_receipts_company_id_client_request_id_key"

// ErrRequestAlreadyPosted is returned when another transaction posted the same
// client request first.
var ErrRequestAlreadyPosted = errors.New("store: the request is already posted")

// warehouseKey is the foreign key that refuses another company's warehouse.
const warehouseKey = "purchase_goods_receipts_warehouse_id_company_id_fkey"

// ErrUnknownWarehouse is returned when the company has no such warehouse.
var ErrUnknownWarehouse = errors.New("store: unknown warehouse")

// Queries wraps the sqlc code of the module.
type Queries struct{ *gen.Queries }

// New returns the queries on db.
func New(db gen.DBTX) *Queries { return &Queries{gen.New(db)} }

// PostedRequest returns the receipt a client request posted, if any.
func (q *Queries) PostedRequest(ctx context.Context, companyID, requestID uuid.UUID) (id uuid.UUID, number string, found bool, err error) {
	row, err := q.GetGoodsReceiptByRequestID(ctx, gen.GetGoodsReceiptByRequestIDParams{
		CompanyID: companyID, ClientRequestID: requestID,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, "", false, nil
	}
	if err != nil {
		return uuid.Nil, "", false, fmt.Errorf("store: get goods receipt by request: %w", err)
	}
	return row.ID, row.DocumentNumber, true, nil
}

// DefaultWarehouse returns the company's default warehouse, or nil when there
// is none: inventory then refuses the receipt.
func (q *Queries) DefaultWarehouse(ctx context.Context, companyID uuid.UUID) (uuid.UUID, error) {
	id, err := q.GetDefaultWarehouseOfCompany(ctx, companyID)
	if errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, nil
	}
	if err != nil {
		return uuid.Nil, fmt.Errorf("store: get default warehouse: %w", err)
	}
	return id, nil
}

// Supplier returns the contact and its name, or nil when there is none.
func (q *Queries) Supplier(ctx context.Context, contactID uuid.UUID) (*domain.Supplier, string, error) {
	row, err := q.GetSupplierByID(ctx, contactID)
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, "", nil
	}
	if err != nil {
		return nil, "", fmt.Errorf("store: get supplier: %w", err)
	}
	return &domain.Supplier{IsSupplier: row.IsSupplier, IsActive: row.IsActive}, row.Name, nil
}

// Units locks the products and returns which exist, the factor of each of their
// units, and the tax rule of those that have one. The lock lasts until the
// transaction ends.
func (q *Queries) Units(ctx context.Context, productIDs []uuid.UUID) (map[uuid.UUID]bool, map[domain.UnitKey]int, map[uuid.UUID]domain.TaxRule, error) {
	locked, err := q.LockProducts(ctx, productIDs)
	if err != nil {
		return nil, nil, nil, fmt.Errorf("store: lock products: %w", err)
	}
	products := make(map[uuid.UUID]bool, len(locked))
	taxRules := make(map[uuid.UUID]domain.TaxRule)
	for _, row := range locked {
		products[row.ID] = true
		if row.TaxRuleID != nil {
			taxRules[row.ID] = domain.TaxRule{ID: *row.TaxRuleID, RatePercent: row.TaxRatePercent}
		}
	}
	rows, err := q.ListProductUnits(ctx, productIDs)
	if err != nil {
		return nil, nil, nil, fmt.Errorf("store: list product units: %w", err)
	}
	factors := make(map[domain.UnitKey]int, len(rows))
	for _, row := range rows {
		factors[domain.UnitKey{ProductID: row.ProductID, UnitID: row.UnitID}] = int(row.ConversionFactor)
	}
	return products, factors, taxRules, nil
}

// InsertReceipt inserts a header. A client request posted meanwhile is
// ErrRequestAlreadyPosted.
func (q *Queries) InsertReceipt(ctx context.Context, params gen.InsertGoodsReceiptParams) error {
	err := q.InsertGoodsReceipt(ctx, params)
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.ConstraintName == requestIDKey {
		return ErrRequestAlreadyPosted
	}
	if errors.As(err, &pgErr) && pgErr.ConstraintName == warehouseKey {
		return ErrUnknownWarehouse
	}
	if err != nil {
		return fmt.Errorf("store: insert goods receipt: %w", err)
	}
	return nil
}

// List returns up to PageSize receipts, newest first, without their lines.
func (q *Queries) List(ctx context.Context, params gen.ListGoodsReceiptsParams) ([]domain.ReceiptRecord, error) {
	rows, err := q.ListGoodsReceipts(ctx, params)
	if err != nil {
		return nil, fmt.Errorf("store: list goods receipts: %w", err)
	}
	records := make([]domain.ReceiptRecord, len(rows))
	for i, row := range rows {
		records[i] = domain.ReceiptRecord{
			ID: row.ID, DocumentNumber: row.DocumentNumber, Status: row.Status,
			ReceiptDate: row.ReceiptDate, SupplierID: row.SupplierID, SupplierName: row.SupplierName,
			SupplierReference: row.SupplierReference, TotalAmount: money.Money{Decimal: row.TotalAmount},
			CreatedAt: row.CreatedAt, CreatedBy: userRef(row.CreatedBy, row.CreatedByName),
			CancelReason: row.CancelReason, CancelledAt: row.CancelledAt,
			CancelledBy: userRef(row.CancelledBy, row.CancelledByName),
		}
	}
	return records, nil
}

// Receipt returns one receipt of the company with its lines.
func (q *Queries) Receipt(ctx context.Context, companyID, receiptID uuid.UUID) (domain.ReceiptRecord, error) {
	row, err := q.GetGoodsReceiptByID(ctx, gen.GetGoodsReceiptByIDParams{ID: receiptID, CompanyID: companyID})
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.ReceiptRecord{}, domain.ErrGoodsReceiptNotFound
	}
	if err != nil {
		return domain.ReceiptRecord{}, fmt.Errorf("store: get goods receipt: %w", err)
	}
	lines, err := q.ListGoodsReceiptLines(ctx, receiptID)
	if err != nil {
		return domain.ReceiptRecord{}, fmt.Errorf("store: list goods receipt lines: %w", err)
	}
	record := domain.ReceiptRecord{
		ID: row.ID, DocumentNumber: row.DocumentNumber, Status: row.Status,
		ReceiptDate: row.ReceiptDate, SupplierID: row.SupplierID, SupplierName: row.SupplierName,
		SupplierReference: row.SupplierReference, CreatedAt: row.CreatedAt,
		TaxMode:        domain.TaxMode(row.TaxMode),
		OrderReference: row.OrderReference, InvoiceDate: row.InvoiceDate,
		WarehouseName: row.WarehouseName, Notes: row.Notes,
		PaymentMethod: domain.PaymentMethod(row.PaymentMethod), DueDate: row.DueDate,
		OtherCostAmount: money.Money{Decimal: row.OtherCostAmount},
		CashbackAmount:  money.Money{Decimal: row.CashbackAmount},
		CreatedBy:       userRef(row.CreatedBy, row.CreatedByName),
		CancelReason:    row.CancelReason,
		CancelledAt:     row.CancelledAt,
		CancelledBy:     userRef(row.CancelledBy, row.CancelledByName),
		Lines:           make([]domain.ReceiptRecordLine, len(lines)),
	}
	if row.TermDays != nil {
		days := int(*row.TermDays)
		record.TermDays = &days
	}
	total, discount, tax := decimal.Zero, decimal.Zero, decimal.Zero
	subtotal, invoiceDiscount := decimal.Zero, decimal.Zero
	for i, l := range lines {
		total = total.Add(l.TotalAmount).Add(l.OtherAmount)
		subtotal = subtotal.Add(l.TotalAmount).Add(l.InvoiceDiscountAmount)
		// With PPN on top, the typed prices did not hold it.
		if record.TaxMode == domain.TaxExcluded {
			subtotal = subtotal.Sub(l.TaxAmount)
		}
		invoiceDiscount = invoiceDiscount.Add(l.InvoiceDiscountAmount)
		discount = discount.Add(l.DiscountAmount)
		tax = tax.Add(l.TaxAmount)
		var unitPrice *money.Money
		if l.HasUnitPrice {
			unitPrice = &money.Money{Decimal: l.UnitPrice}
		}
		record.Lines[i] = domain.ReceiptRecordLine{
			LineNo: int(l.LineNo), ProductID: l.ProductID, ProductCode: l.ProductCode,
			ProductName: l.ProductName, UnitID: l.UnitID, UnitName: l.UnitName,
			ConversionFactor: int(l.ConversionFactor),
			Quantity:         money.Quantity{Decimal: l.Quantity},
			BaseQuantity:     money.Quantity{Decimal: l.BaseQuantity},
			BaseUnitName:     l.BaseUnitName, TotalAmount: money.Money{Decimal: l.TotalAmount},
			UnitPrice: unitPrice, DiscountType: domain.DiscountType(l.DiscountType),
			DiscountValue: l.DiscountValue, DiscountAmount: money.Money{Decimal: l.DiscountAmount},
			TaxRatePercent: l.TaxRatePercent, TaxAmount: money.Money{Decimal: l.TaxAmount},
			CostAmount:  money.Money{Decimal: l.TotalAmount.Add(l.OtherAmount)},
			BatchNumber: l.BatchNumber, ExpiryDate: l.ExpiryDate,
		}
	}
	record.TotalAmount = money.Money{Decimal: total}
	record.SubtotalAmount = money.Money{Decimal: subtotal}
	record.InvoiceDiscountAmount = money.Money{Decimal: invoiceDiscount}
	record.DiscountAmount = money.Money{Decimal: discount}
	record.TaxAmount = money.Money{Decimal: tax}
	return record, nil
}

func userRef(id *uuid.UUID, name *string) *domain.UserRef {
	if id == nil || name == nil {
		return nil
	}
	return &domain.UserRef{ID: *id, DisplayName: *name}
}

// Locked returns the header of one receipt of the company and locks it until the
// transaction ends.
func (q *Queries) Locked(ctx context.Context, companyID, receiptID uuid.UUID) (gen.LockGoodsReceiptRow, error) {
	row, err := q.LockGoodsReceipt(ctx, gen.LockGoodsReceiptParams{ID: receiptID, CompanyID: companyID})
	if errors.Is(err, pgx.ErrNoRows) {
		return row, domain.ErrGoodsReceiptNotFound
	}
	if err != nil {
		return row, fmt.Errorf("store: lock goods receipt: %w", err)
	}
	return row, nil
}
