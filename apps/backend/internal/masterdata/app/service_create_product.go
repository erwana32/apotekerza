package app

import (
	"context"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/masterdata/store"
	"github.com/erwana32/apotekerza/internal/platform/db"
	"github.com/erwana32/apotekerza/internal/platform/ids"
)

// CreateProduct creates a product with its unit set in one transaction and
// audits it. The SKU is normalized first; the units must contain exactly one
// smallest unit (factor 1). A unit id sent by the client is ignored on create:
// units start with no identity of their own.
func (s *Service) CreateProduct(ctx context.Context, actor Actor, in ProductInput) (domain.Product, error) {
	product := in.normalized().toDomain(uuid.Nil)
	productID, err := ids.New()
	if err != nil {
		return domain.Product{}, asDomainError(err)
	}
	product.ID = productID
	for i := range product.Units {
		product.Units[i].ID = uuid.Nil
		product.Units[i].ProductID = productID
	}
	if err := domain.ValidateProduct(product); err != nil {
		return domain.Product{}, err
	}
	if err := domain.ValidateCategoryIDs(in.CategoryIDs); err != nil {
		return domain.Product{}, err
	}
	for i := range product.Units {
		if product.Units[i].ID, err = ids.New(); err != nil {
			return domain.Product{}, asDomainError(err)
		}
	}

	err = db.WithTx(ctx, s.pool, func(ctx context.Context, tx pgx.Tx) error {
		queries := store.New(tx)
		if err := ensureTaxRule(ctx, queries, product.TaxRuleID); err != nil {
			return err
		}
		// A new product holds nothing yet, so every category and unit must be active.
		categories, err := resolveProductMasters(ctx, queries, actor.CompanyID, in.CategoryIDs, product.Units, nil, nil)
		if err != nil {
			return err
		}
		product.Categories = categories
		product.Rack, err = resolveProductRack(ctx, queries, actor.CompanyID, in.RackID, nil)
		if err != nil {
			return err
		}

		created, err := queries.InsertProduct(ctx, insertProductParams(product, actor.userID()))
		if err != nil {
			return productStoreError(err)
		}
		for _, unit := range product.Units {
			if _, err := queries.InsertProductUnit(ctx, insertProductUnitParams(unit, actor.userID())); err != nil {
				return unitStoreError(err, unit.UnitID)
			}
		}
		if err := queries.ReplaceProductCategories(ctx, product.ID, categoryIDsOf(categories)); err != nil {
			return err
		}

		product.CreatedAt = created.CreatedAt
		product.CreatedBy = actor.ref()
		product.UpdatedAt = created.UpdatedAt
		product.UpdatedBy = actor.ref()
		return s.recordAudit(ctx, tx, AuditEvent{
			CompanyID:   actor.CompanyID,
			ActorUserID: actor.userID(),
			Action:      domain.ActionCreate,
			Entity:      domain.EntityProduct,
			EntityID:    &product.ID,
			Changes:     productAuditChanges(domain.Product{}, product),
		})
	})
	if err != nil {
		return domain.Product{}, asDomainError(err)
	}
	return product, nil
}
