// Package store is the data access of the pos module.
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
	"github.com/erwana32/apotekerza/internal/pos/domain"
	"github.com/erwana32/apotekerza/internal/pos/store/gen"
)

// requestIDKey is the unique constraint that stops a repeated request.
const requestIDKey = "pos_sales_company_id_client_request_id_key"

// ErrRequestAlreadyPosted is returned when another transaction posted the same
// client request first.
var ErrRequestAlreadyPosted = errors.New("store: the request is already posted")

// Queries wraps the sqlc code of the module.
type Queries struct{ *gen.Queries }

// New returns the queries on db.
func New(db gen.DBTX) *Queries { return &Queries{gen.New(db)} }

// PostedRequest returns the sale a client request posted, if any.
func (q *Queries) PostedRequest(ctx context.Context, companyID, requestID uuid.UUID) (uuid.UUID, bool, error) {
	id, err := q.GetSaleByRequestID(ctx, gen.GetSaleByRequestIDParams{CompanyID: companyID, ClientRequestID: requestID})
	if errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, false, nil
	}
	if err != nil {
		return uuid.Nil, false, fmt.Errorf("store: get sale by request: %w", err)
	}
	return id, true, nil
}

// InsertHeader inserts a sale. A client request posted meanwhile is
// ErrRequestAlreadyPosted.
func (q *Queries) InsertHeader(ctx context.Context, params gen.InsertSaleParams) error {
	err := q.InsertSale(ctx, params)
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.ConstraintName == requestIDKey {
		return ErrRequestAlreadyPosted
	}
	if err != nil {
		return fmt.Errorf("store: insert sale: %w", err)
	}
	return nil
}

// Sale returns one sale of the company with its lines.
func (q *Queries) Sale(ctx context.Context, companyID, saleID uuid.UUID) (domain.SaleRecord, error) {
	row, err := q.GetSaleByID(ctx, gen.GetSaleByIDParams{ID: saleID, CompanyID: companyID})
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.SaleRecord{}, domain.ErrSaleNotFound
	}
	if err != nil {
		return domain.SaleRecord{}, fmt.Errorf("store: get sale: %w", err)
	}
	lines, err := q.ListSaleLines(ctx, saleID)
	if err != nil {
		return domain.SaleRecord{}, fmt.Errorf("store: list sale lines: %w", err)
	}
	record := domain.SaleRecord{
		ID: row.ID, DocumentNumber: row.DocumentNumber, Status: row.Status,
		SaleDate: row.SaleDate, CreatedAt: row.CreatedAt,
		Tendered: money.Money{Decimal: row.TenderedAmount},
		Lines:    make([]domain.SaleRecordLine, len(lines)),
	}
	if row.CreatedBy != nil && row.CreatedByName != nil {
		record.CreatedBy = &domain.UserRef{ID: *row.CreatedBy, DisplayName: *row.CreatedByName}
	}
	subtotal, tax, total := decimal.Zero, decimal.Zero, decimal.Zero
	for i, l := range lines {
		subtotal, tax, total = subtotal.Add(l.SubtotalAmount), tax.Add(l.TaxAmount), total.Add(l.TotalAmount)
		record.Lines[i] = domain.SaleRecordLine{
			LineNo: int(l.LineNo), ProductID: l.ProductID, ProductCode: l.ProductCode, ProductName: l.ProductName,
			UnitID: l.UnitID, UnitName: l.UnitName, ConversionFactor: int(l.ConversionFactor),
			Quantity:     money.Quantity{Decimal: l.Quantity},
			BaseQuantity: money.Quantity{Decimal: l.BaseQuantity},
			UnitPrice:    money.Money{Decimal: l.UnitPriceAmount},
			Subtotal:     money.Money{Decimal: l.SubtotalAmount},
			Tax:          money.Money{Decimal: l.TaxAmount},
			Total:        money.Money{Decimal: l.TotalAmount},
		}
	}
	record.Subtotal, record.Tax = money.Money{Decimal: subtotal}, money.Money{Decimal: tax}
	record.Total = money.Money{Decimal: total}
	record.Change = money.Money{Decimal: row.TenderedAmount.Sub(total)}
	return record, nil
}

// List returns up to PageSize sales, newest first, without their lines.
func (q *Queries) List(ctx context.Context, params gen.ListSalesParams) ([]domain.SaleRecord, error) {
	rows, err := q.ListSales(ctx, params)
	if err != nil {
		return nil, fmt.Errorf("store: list sales: %w", err)
	}
	records := make([]domain.SaleRecord, len(rows))
	for i, row := range rows {
		records[i] = domain.SaleRecord{
			ID: row.ID, DocumentNumber: row.DocumentNumber, Status: row.Status,
			SaleDate: row.SaleDate, CreatedAt: row.CreatedAt, Total: money.Money{Decimal: row.TotalAmount},
		}
		if row.CreatedBy != nil && row.CreatedByName != nil {
			records[i].CreatedBy = &domain.UserRef{ID: *row.CreatedBy, DisplayName: *row.CreatedByName}
		}
	}
	return records, nil
}
