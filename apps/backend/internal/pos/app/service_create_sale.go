package app

import (
	"context"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/shopspring/decimal"

	"github.com/erwana32/apotekerza/internal/finance"
	"github.com/erwana32/apotekerza/internal/inventory"
	"github.com/erwana32/apotekerza/internal/platform/db"
	"github.com/erwana32/apotekerza/internal/platform/ids"
	"github.com/erwana32/apotekerza/internal/platform/money"
	"github.com/erwana32/apotekerza/internal/pos/domain"
	"github.com/erwana32/apotekerza/internal/pos/store"
	"github.com/erwana32/apotekerza/internal/pos/store/gen"
)

// CreatedSale names the sale a request posted.
type CreatedSale struct {
	ID uuid.UUID
	// Replayed is true when an earlier request had already posted it.
	Replayed bool
}

// CreateSale posts a cash sale: the header, the stock, its lines, the payment,
// the journals, and the audit entry, in one transaction. A repeated
// ClientRequestID returns the first sale and ignores the new input.
func (s *Service) CreateSale(ctx context.Context, actor Actor, input domain.NewSale) (CreatedSale, error) {
	var created CreatedSale
	err := db.WithTx(ctx, s.pool, func(ctx context.Context, tx pgx.Tx) error {
		queries := store.New(tx)
		id, found, err := queries.PostedRequest(ctx, actor.CompanyID, input.ClientRequestID)
		if err != nil {
			return err
		}
		if found {
			created = CreatedSale{ID: id, Replayed: true}
			return nil
		}
		created, err = s.post(ctx, tx, queries, actor, input)
		return err
	})
	// The same request, sent twice at once: this one rolled back completely. It
	// may have failed for another reason, for example a price that changed after
	// the other one posted, so look whatever the failure was.
	if err != nil {
		id, found, lookupErr := store.New(s.pool).PostedRequest(ctx, actor.CompanyID, input.ClientRequestID)
		if lookupErr == nil && found {
			return CreatedSale{ID: id, Replayed: true}, nil
		}
	}
	if err != nil {
		return CreatedSale{}, fmt.Errorf("pos: create sale: %w", err)
	}
	return created, nil
}

func (s *Service) post(ctx context.Context, tx pgx.Tx, queries *store.Queries, actor Actor, input domain.NewSale) (CreatedSale, error) {
	none := CreatedSale{}
	productIDs := productIDsOf(input.Lines)
	locked, err := queries.LockSaleProducts(ctx, productIDs)
	if err != nil {
		return none, fmt.Errorf("lock products: %w", err)
	}
	products := make(map[uuid.UUID]domain.Product, len(locked))
	for _, row := range locked {
		products[row.ID] = productOf(row.DrugClass, row.RequiresPrescription, row.IsSold)
	}
	for _, id := range productIDs {
		product, found := products[id]
		if !found {
			return none, domain.ErrProductNotFound
		}
		switch product.Blocked() {
		case domain.BlockedNotSold:
			return none, domain.ErrProductNotSold.WithDetail("productId", id.String())
		case domain.BlockedPrescription:
			return none, domain.ErrPrescriptionRequired.WithDetail("productId", id.String())
		}
	}
	units, err := unitsOf(ctx, queries.Queries, productIDs)
	if err != nil {
		return none, err
	}
	pricing, err := priceLines(input.Lines, units)
	if err != nil {
		return none, err
	}
	if !pricing.Total.Equal(input.ExpectedTotal.Decimal) {
		return none, domain.ErrPriceChanged.WithDetail("totalAmount", pricing.Total.StringFixed(money.MoneyScale))
	}
	pricing, err = pricing.Paid(input.Tendered)
	if err != nil {
		return none, err
	}
	warehouseID, err := queries.GetSaleWarehouse(ctx, actor.CompanyID)
	if errors.Is(err, pgx.ErrNoRows) {
		return none, inventory.ErrWarehouseNotFound
	}
	if err != nil {
		return none, fmt.Errorf("default warehouse: %w", err)
	}

	saleID, err := ids.New()
	if err != nil {
		return none, err
	}
	date := domain.SaleDate(s.clock.Now())
	// Numbered before the stock: two sales wait for each other here, before
	// either holds a batch or a journal number.
	sequence, err := queries.NextSaleNumber(ctx, gen.NextSaleNumberParams{CompanyID: actor.CompanyID, Period: domain.SalePeriod(date)})
	if err != nil {
		return none, fmt.Errorf("next number: %w", err)
	}
	number := domain.SaleNumber(date, sequence)
	if err := queries.InsertHeader(ctx, gen.InsertSaleParams{
		ID: saleID, CompanyID: actor.CompanyID, DocumentNumber: number, SaleDate: date,
		WarehouseID: warehouseID, ClientRequestID: input.ClientRequestID,
		ClientCreatedAt: input.ClientCreatedAt, CreatedBy: actor.userID(),
	}); err != nil {
		return none, err
	}

	issue := inventory.Issue{
		CompanyID: actor.CompanyID, Date: date, SourceType: domain.SourceSale, SourceID: saleID,
		Description: "Penjualan " + number, Lines: make([]inventory.IssueLine, len(input.Lines)),
	}
	factors := make([]int, len(input.Lines))
	for i, line := range input.Lines {
		factors[i] = units[[2]uuid.UUID{line.ProductID, line.UnitID}].factor
		issue.Lines[i] = inventory.IssueLine{ProductID: line.ProductID, Quantity: line.Quantity.MultipliedBy(factors[i])}
	}
	// inventory takes the stock and posts its cost, before any journal of ours.
	issued, err := inventory.ReserveAndIssue(ctx, tx, issue, actor.userID())
	if err != nil {
		return none, err
	}

	for i, line := range input.Lines {
		cost := decimal.Zero
		for _, allocation := range issued.Lines[i] {
			cost = cost.Add(allocation.Value.Decimal)
		}
		lineID, err := ids.New()
		if err != nil {
			return none, err
		}
		priced := pricing.Lines[i]
		if err := queries.InsertSaleLine(ctx, gen.InsertSaleLineParams{
			ID: lineID, CompanyID: actor.CompanyID, SaleID: saleID, LineNo: int32(i + 1),
			ProductID: line.ProductID, UnitID: line.UnitID, ConversionFactor: int32(factors[i]),
			Quantity: line.Quantity.Decimal, BaseQuantity: issue.Lines[i].Quantity.Decimal,
			UnitPriceAmount: units[[2]uuid.UUID{line.ProductID, line.UnitID}].price.Decimal,
			SubtotalAmount:  priced.Subtotal.Decimal, TaxAmount: priced.Tax.Decimal,
			TotalAmount: priced.Total.Decimal, CostAmount: cost,
		}); err != nil {
			return none, fmt.Errorf("insert line: %w", err)
		}
	}
	paymentID, err := ids.New()
	if err != nil {
		return none, err
	}
	if err := queries.InsertSalePayment(ctx, gen.InsertSalePaymentParams{
		ID: paymentID, CompanyID: actor.CompanyID, SaleID: saleID,
		Amount: pricing.Total.Decimal, TenderedAmount: pricing.Tendered.Decimal,
	}); err != nil {
		return none, fmt.Errorf("insert payment: %w", err)
	}

	if _, err := finance.PostJournal(ctx, tx, finance.JournalEntry{
		CompanyID: actor.CompanyID, EntryDate: date, Description: "Penjualan " + number,
		SourceType: domain.SourceSale, SourceID: &saleID,
		Lines: []finance.JournalLine{
			{Account: finance.Cash, Debit: pricing.Total},
			{Account: finance.SalesRevenue, Credit: pricing.Subtotal},
		},
	}, actor.userID()); err != nil {
		return none, fmt.Errorf("post journal: %w", err)
	}
	if err := s.audit.RecordAuditTx(ctx, tx, AuditEvent{
		CompanyID: actor.CompanyID, ActorUserID: actor.userID(),
		Action: domain.ActionCreate, Entity: domain.EntitySale, EntityID: &saleID,
		Changes: map[string]any{
			"documentNumber": map[string]any{"from": nil, "to": number},
			"totalAmount":    map[string]any{"from": nil, "to": pricing.Total.StringFixed(money.MoneyScale)},
		},
	}); err != nil {
		return none, fmt.Errorf("record audit: %w", err)
	}
	return CreatedSale{ID: saleID}, nil
}
