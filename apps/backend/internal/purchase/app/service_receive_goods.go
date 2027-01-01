package app

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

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
	today := domain.ReceiptDate(s.clock.Now())
	input, err := input.Dated(today)
	if err != nil {
		return none, err
	}
	if err := input.Validate(); err != nil {
		return none, err
	}
	if err := input.CheckExpiry(today); err != nil {
		return none, err
	}
	// The header records the warehouse the stock really goes to.
	if input.WarehouseID == uuid.Nil {
		if input.WarehouseID, err = queries.DefaultWarehouse(ctx, actor.CompanyID); err != nil {
			return none, err
		}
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
	products, factors, taxRules, err := queries.Units(ctx, productIDs)
	if err != nil {
		return none, err
	}
	lines, err := domain.ConvertLines(input.Lines, products, factors)
	if err != nil {
		return none, err
	}

	pricing, err := input.Price(taxRules)
	if err != nil {
		return none, err
	}

	receiptID, err := ids.New()
	if err != nil {
		return none, err
	}
	date := input.ReceiptDate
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
		TaxMode: string(input.TaxMode), OrderReference: optional(input.OrderReference),
		InvoiceDate: input.InvoiceDate, WarehouseID: optionalID(input.WarehouseID), Notes: optional(input.Notes),
		PaymentMethod: string(input.PaymentMethod), TermDays: optionalDays(input.TermDays), DueDate: input.DueDate(),
		DiscountType: string(discountTypeOf(input)), DiscountValue: input.DiscountValue,
		OtherCostAmount: input.OtherCost.Decimal, CashbackAmount: input.Cashback.Decimal,
	}); errors.Is(err, store.ErrUnknownWarehouse) {
		return none, inventory.ErrWarehouseNotFound
	} else if err != nil {
		return none, err
	}

	stock := make([]inventory.ReceiptLine, len(lines))
	for i, line := range lines {
		stock[i] = inventory.ReceiptLine{
			ProductID: line.ProductID, Quantity: line.BaseQuantity, TotalValue: pricing.Lines[i].Cost,
			BatchNumber: line.BatchNumber, ExpiryDate: line.ExpiryDate,
		}
	}
	// inventory writes the batches, the movements, and the journal.
	credit := finance.AccountsPayable
	if input.PaymentMethod == domain.PaymentCash {
		credit = finance.Cash
	}
	result, err := inventory.Receive(ctx, tx, inventory.Receipt{
		CompanyID: actor.CompanyID, Date: date,
		SourceType: domain.SourceGoodsReceipt, SourceID: receiptID,
		Description:   domain.JournalDescription(number, supplierName),
		CreditAccount: credit, WarehouseID: input.WarehouseID, Lines: stock,
	}, actor.userID())
	if err != nil {
		return none, err
	}

	for i, line := range lines {
		priced := pricing.Lines[i]
		var taxRuleID *uuid.UUID
		if rule, ok := taxRules[line.ProductID]; ok && input.TaxMode != domain.TaxNone {
			taxRuleID = &rule.ID
		}
		lineID, err := ids.New()
		if err != nil {
			return none, err
		}
		if err := queries.InsertGoodsReceiptLine(ctx, gen.InsertGoodsReceiptLineParams{
			ID: lineID, CompanyID: actor.CompanyID, GoodsReceiptID: receiptID, LineNo: int32(i + 1),
			ProductID: line.ProductID, UnitID: line.UnitID, ConversionFactor: int32(line.ConversionFactor),
			Quantity: line.Quantity.Decimal, BaseQuantity: line.BaseQuantity.Decimal,
			TotalAmount: priced.Total.Decimal, BatchID: result.BatchIDs[i],
			UnitPriceAmount: line.UnitPrice.Decimal, DiscountType: string(line.DiscountType),
			DiscountValue: line.DiscountValue, DiscountAmount: priced.Discount.Decimal,
			TaxRuleID: taxRuleID, TaxRatePercent: priced.TaxRatePercent, TaxAmount: priced.Tax.Decimal,
			InvoiceDiscountAmount: priced.InvoiceDiscount.Decimal, OtherAmount: priced.Other.Decimal,
		}); err != nil {
			return none, fmt.Errorf("insert line: %w", err)
		}
	}

	changes := map[string]any{}
	for field, value := range map[string]any{
		"documentNumber":    number,
		"supplier":          strings.TrimSpace(supplierName),
		"supplierReference": input.SupplierReference,
		"taxAmount":         pricing.Tax.StringFixed(money.MoneyScale),
		"totalAmount":       pricing.Total.StringFixed(money.MoneyScale),
		"receiptDate":       date.Format(time.DateOnly),
		"paymentMethod":     string(input.PaymentMethod),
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

func optional(text string) *string {
	if text == "" {
		return nil
	}
	return &text
}

func optionalID(id uuid.UUID) *uuid.UUID {
	if id == uuid.Nil {
		return nil
	}
	return &id
}

func optionalDays(days int) *int32 {
	if days == 0 {
		return nil
	}
	value := int32(days)
	return &value
}

// discountTypeOf is the stored type: percent when no discount was typed.
func discountTypeOf(input domain.GoodsReceipt) domain.DiscountType {
	if input.DiscountType == "" {
		return domain.DiscountPercent
	}
	return input.DiscountType
}
