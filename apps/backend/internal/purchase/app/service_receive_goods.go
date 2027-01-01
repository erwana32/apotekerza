package app

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/shopspring/decimal"

	"github.com/erwana32/apotekerza/internal/finance"
	"github.com/erwana32/apotekerza/internal/inventory"
	"github.com/erwana32/apotekerza/internal/platform/db"
	"github.com/erwana32/apotekerza/internal/platform/ids"
	"github.com/erwana32/apotekerza/internal/platform/money"
	"github.com/erwana32/apotekerza/internal/purchase/domain"
	"github.com/erwana32/apotekerza/internal/purchase/store"
	"github.com/erwana32/apotekerza/internal/purchase/store/gen"
)

// ReceivedGoods names the receipt a request posted.
type ReceivedGoods struct {
	ID             uuid.UUID
	DocumentNumber string
	// Replayed is true when an earlier request had already posted it.
	Replayed bool
}

// ReceiveGoods posts a goods receipt: the header, its lines, the stock, the
// payable journal, and the audit entry, in one transaction. A repeated
// ClientRequestID returns the first receipt and ignores the new input.
func (s *Service) ReceiveGoods(ctx context.Context, actor Actor, input domain.GoodsReceipt) (ReceivedGoods, error) {
	input = input.Normalized()
	var received ReceivedGoods
	err := db.WithTx(ctx, s.pool, func(ctx context.Context, tx pgx.Tx) error {
		queries := store.New(tx)
		id, number, found, err := queries.PostedRequest(ctx, actor.CompanyID, input.ClientRequestID)
		if err != nil {
			return err
		}
		if found {
			received = ReceivedGoods{ID: id, DocumentNumber: number, Replayed: true}
			return nil
		}
		received, err = s.post(ctx, tx, queries, actor, input)
		return err
	})
	// The same request, sent twice at once: this one rolled back completely.
	if errors.Is(err, store.ErrRequestAlreadyPosted) {
		id, number, found, lookupErr := store.New(s.pool).PostedRequest(ctx, actor.CompanyID, input.ClientRequestID)
		if lookupErr == nil && found {
			return ReceivedGoods{ID: id, DocumentNumber: number, Replayed: true}, nil
		}
	}
	if err != nil {
		return ReceivedGoods{}, fmt.Errorf("purchase: receive goods: %w", err)
	}
	return received, nil
}

func (s *Service) post(ctx context.Context, tx pgx.Tx, queries *store.Queries, actor Actor, input domain.GoodsReceipt) (ReceivedGoods, error) {
	none := ReceivedGoods{}
	if err := input.Validate(); err != nil {
		return none, err
	}
	supplier, supplierName, err := queries.Supplier(ctx, input.SupplierID)
	if err != nil {
		return none, err
	}
	if err := domain.CheckSupplier(supplier); err != nil {
		return none, err
	}
	productIDs := make([]uuid.UUID, len(input.Lines))
	for i, line := range input.Lines {
		productIDs[i] = line.ProductID
	}
	products, factors, err := queries.Units(ctx, productIDs)
	if err != nil {
		return none, err
	}
	lines, err := domain.ConvertLines(input.Lines, products, factors)
	if err != nil {
		return none, err
	}

	receiptID, err := ids.New()
	if err != nil {
		return none, err
	}
	date := domain.ReceiptDate(s.clock.Now())
	sequence, err := queries.NextGoodsReceiptNumber(ctx, gen.NextGoodsReceiptNumberParams{
		CompanyID: actor.CompanyID, Period: domain.ReceiptPeriod(date),
	})
	if err != nil {
		return none, fmt.Errorf("next number: %w", err)
	}
	number := domain.ReceiptNumber(date, sequence)
	var reference *string
	if input.SupplierReference != "" {
		reference = &input.SupplierReference
	}
	// Before the stock, so a duplicate request fails before it writes more.
	if err := queries.InsertReceipt(ctx, gen.InsertGoodsReceiptParams{
		ID: receiptID, CompanyID: actor.CompanyID, DocumentNumber: number, ReceiptDate: date,
		SupplierID: input.SupplierID, SupplierReference: reference,
		ClientRequestID: input.ClientRequestID, CreatedBy: actor.userID(),
	}); err != nil {
		return none, err
	}

	total := decimal.Zero
	stock := make([]inventory.ReceiptLine, len(lines))
	for i, line := range lines {
		total = total.Add(line.TotalAmount.Decimal)
		stock[i] = inventory.ReceiptLine{
			ProductID: line.ProductID, Quantity: line.BaseQuantity, TotalValue: line.TotalAmount,
			BatchNumber: line.BatchNumber, ExpiryDate: line.ExpiryDate,
		}
	}
	// inventory writes the batches, the movements, and the payable journal.
	result, err := inventory.Receive(ctx, tx, inventory.Receipt{
		CompanyID: actor.CompanyID, Date: date,
		SourceType: domain.SourceGoodsReceipt, SourceID: receiptID,
		Description:   domain.JournalDescription(number, supplierName),
		CreditAccount: finance.AccountsPayable, Lines: stock,
	}, actor.userID())
	if err != nil {
		return none, err
	}

	for i, line := range lines {
		lineID, err := ids.New()
		if err != nil {
			return none, err
		}
		if err := queries.InsertGoodsReceiptLine(ctx, gen.InsertGoodsReceiptLineParams{
			ID: lineID, CompanyID: actor.CompanyID, GoodsReceiptID: receiptID, LineNo: int32(i + 1),
			ProductID: line.ProductID, UnitID: line.UnitID, ConversionFactor: int32(line.ConversionFactor),
			Quantity: line.Quantity.Decimal, BaseQuantity: line.BaseQuantity.Decimal,
			TotalAmount: line.TotalAmount.Decimal, BatchID: result.BatchIDs[i],
		}); err != nil {
			return none, fmt.Errorf("insert line: %w", err)
		}
	}

	changes := map[string]any{}
	for field, value := range map[string]any{
		"documentNumber":    number,
		"supplier":          strings.TrimSpace(supplierName),
		"supplierReference": input.SupplierReference,
		"totalAmount":       total.StringFixed(money.MoneyScale),
	} {
		if value != "" {
			changes[field] = map[string]any{"from": nil, "to": value}
		}
	}
	if err := s.audit.RecordAuditTx(ctx, tx, AuditEvent{
		CompanyID: actor.CompanyID, ActorUserID: actor.userID(),
		Action: domain.ActionCreate, Entity: domain.EntityGoodsReceipt, EntityID: &receiptID,
		Changes: changes,
	}); err != nil {
		return none, fmt.Errorf("record audit: %w", err)
	}
	return ReceivedGoods{ID: receiptID, DocumentNumber: number}, nil
}
