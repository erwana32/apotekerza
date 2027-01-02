package app

import (
	"context"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/erwana32/apotekerza/internal/inventory"
	"github.com/erwana32/apotekerza/internal/platform/db"
	"github.com/erwana32/apotekerza/internal/platform/money"
	"github.com/erwana32/apotekerza/internal/pos/domain"
	"github.com/erwana32/apotekerza/internal/pos/store"
)

// PreviewLine is what the screen shows about one line before it is sold.
type PreviewLine struct {
	ProductID, UnitID uuid.UUID
	UnitPrice, Total  money.Money
	ConversionFactor  int
	// Available is the sellable stock of the product in its smallest unit.
	Available    money.Quantity
	BaseUnitName string
	// Blocked is why the product cannot be sold here, or empty.
	Blocked string
}

// Preview is a priced sale that was not saved.
type Preview struct {
	Lines []PreviewLine
	Total money.Money
}

// PreviewSale prices the lines and reads the stock. It writes and reserves
// nothing: CreateSale checks everything again.
func (s *Service) PreviewSale(ctx context.Context, companyID uuid.UUID, lines []domain.LineInput) (Preview, error) {
	var preview Preview
	err := db.WithTx(ctx, s.pool, func(ctx context.Context, tx pgx.Tx) error {
		queries := store.New(tx)
		productIDs := productIDsOf(lines)
		rows, err := queries.ListSaleProducts(ctx, productIDs)
		if err != nil {
			return fmt.Errorf("list products: %w", err)
		}
		products := make(map[uuid.UUID]domain.Product, len(rows))
		for _, row := range rows {
			products[row.ID] = productOf(row.DrugClass, row.RequiresPrescription, row.IsSold)
		}
		for _, id := range productIDs {
			if _, found := products[id]; !found {
				return domain.ErrProductNotFound
			}
		}
		units, err := unitsOf(ctx, queries.Queries, productIDs)
		if err != nil {
			return err
		}
		pricing, err := priceLines(lines, units)
		if err != nil {
			return err
		}
		available, err := inventory.Available(ctx, tx, companyID, domain.SaleDate(s.clock.Now()), productIDs)
		if err != nil {
			return err
		}
		preview = Preview{Lines: make([]PreviewLine, len(lines)), Total: pricing.Total}
		for i, line := range lines {
			unit := units[[2]uuid.UUID{line.ProductID, line.UnitID}]
			preview.Lines[i] = PreviewLine{
				ProductID: line.ProductID, UnitID: line.UnitID,
				UnitPrice: unit.price, Total: pricing.Lines[i].Total, ConversionFactor: unit.factor,
				Available: available[line.ProductID], BaseUnitName: unit.baseName,
				Blocked: products[line.ProductID].Blocked(),
			}
		}
		return nil
	})
	if err != nil {
		return Preview{}, fmt.Errorf("pos: preview sale: %w", err)
	}
	return preview, nil
}

func productIDsOf(lines []domain.LineInput) []uuid.UUID {
	ids := make([]uuid.UUID, len(lines))
	for i, line := range lines {
		ids[i] = line.ProductID
	}
	return ids
}

func productOf(class *string, requiresPrescription, isSold bool) domain.Product {
	product := domain.Product{RequiresPrescription: requiresPrescription, IsSold: isSold}
	if class != nil {
		product.DrugClass = *class
	}
	return product
}
