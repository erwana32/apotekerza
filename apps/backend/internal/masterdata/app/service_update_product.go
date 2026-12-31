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

// UpdateProduct replaces the editable fields, the unit set, and the category set in one
// transaction and audits what moved. Deactivating means IsSold false; a product
// is never deleted. The smallest unit is locked once the product has stock
// movements, because stock and cost are kept in that unit.
func (s *Service) UpdateProduct(ctx context.Context, actor Actor, productID uuid.UUID, in ProductInput) (domain.Product, error) {
	proposed := in.normalized().toDomain(productID)
	if err := domain.ValidateProduct(proposed); err != nil {
		return domain.Product{}, err
	}
	if err := domain.ValidateCategoryIDs(in.CategoryIDs); err != nil {
		return domain.Product{}, err
	}

	var updated domain.Product
	err := db.WithTx(ctx, s.pool, func(ctx context.Context, tx pgx.Tx) error {
		queries := store.New(tx)

		if err := queries.LockProduct(ctx, productID); err != nil {
			return productStoreError(err)
		}
		before, err := queries.GetProductByID(ctx, productID)
		if err != nil {
			return productStoreError(err)
		}
		before.Units, err = queries.ListProductUnitsByProductID(ctx, productID)
		if err != nil {
			return err
		}

		before.Categories, err = queries.ListProductCategoryRefs(ctx, productID)
		if err != nil {
			return err
		}

		if err := checkUnitOwnership(before.Units, proposed.Units); err != nil {
			return err
		}
		if err := ensureTaxRule(ctx, queries, proposed.TaxRuleID); err != nil {
			return err
		}
		// An inactive category or unit is accepted only when the product already has it.
		proposed.Categories, err = resolveProductMasters(ctx, queries, actor.CompanyID, in.CategoryIDs,
			proposed.Units, heldCategoryIDs(before.Categories), heldUnitIDs(before.Units))
		if err != nil {
			return err
		}
		proposed.Rack, err = resolveProductRack(ctx, queries, actor.CompanyID, in.RackID, rackID(before.Rack))
		if err != nil {
			return err
		}
		if domain.SmallestUnitChanged(before.Units, proposed.Units) {
			hasMovements, err := queries.ProductHasStockMovements(ctx, productID)
			if err != nil {
				return err
			}
			if hasMovements {
				return domain.ErrSmallestUnitLocked
			}
		}

		stored, err := queries.UpdateProduct(ctx, updateProductParams(proposed, actor.userID()))
		if err != nil {
			return productStoreError(err)
		}
		if err := syncProductUnits(ctx, queries, before.Units, &proposed, actor.userID()); err != nil {
			return err
		}
		if err := queries.ReplaceProductCategories(ctx, productID, categoryIDsOf(proposed.Categories)); err != nil {
			return err
		}

		updated = stored
		updated.Units = proposed.Units
		updated.Categories = proposed.Categories
		updated.Rack = proposed.Rack
		updated.CreatedBy = before.CreatedBy
		updated.UpdatedBy = actor.ref()
		return s.recordAudit(ctx, tx, AuditEvent{
			CompanyID:   actor.CompanyID,
			ActorUserID: actor.userID(),
			Action:      productAction(before.IsSold, updated.IsSold),
			Entity:      domain.EntityProduct,
			EntityID:    &updated.ID,
			Changes:     productAuditChanges(before, updated),
		})
	})
	if err != nil {
		return domain.Product{}, asDomainError(err)
	}
	return updated, nil
}

// syncProductUnits makes the stored unit rows match the proposed set: rows the
// client dropped are deleted, rows it kept are updated, and units without an id
// are inserted. The proposed slice is updated in place with the new ids, so the
// response carries them.
//
// Order matters because the database allows one factor-1 row and one row per
// name: deletions run first, then the units that stop being the smallest, then
// inserts, and the unit that becomes the smallest is written last, so no
// transient state violates a unique index.
func syncProductUnits(ctx context.Context, queries *store.Queries, before []domain.ProductUnit, after *domain.Product, by *uuid.UUID) error {
	present := make(map[uuid.UUID]bool, len(after.Units))
	for _, unit := range after.Units {
		if unit.ID != uuid.Nil {
			present[unit.ID] = true
		}
	}
	for _, unit := range before {
		if !present[unit.ID] {
			if err := queries.DeleteProductUnit(ctx, unit.ID); err != nil {
				return err
			}
		}
	}

	for i := range after.Units {
		unit := after.Units[i]
		if unit.ID == uuid.Nil || unit.ConversionFactor == 1 {
			continue
		}
		if _, err := queries.UpdateProductUnit(ctx, updateProductUnitParams(unit, by)); err != nil {
			return unitStoreError(err, unit.UnitID)
		}
	}
	for i := range after.Units {
		unit := after.Units[i]
		if unit.ID == uuid.Nil || unit.ConversionFactor != 1 {
			continue
		}
		if _, err := queries.UpdateProductUnit(ctx, updateProductUnitParams(unit, by)); err != nil {
			return unitStoreError(err, unit.UnitID)
		}
	}

	for i := range after.Units {
		unit := &after.Units[i]
		if unit.ID != uuid.Nil || unit.ConversionFactor == 1 {
			continue
		}
		if err := insertProductUnit(ctx, queries, unit, by); err != nil {
			return err
		}
	}
	for i := range after.Units {
		unit := &after.Units[i]
		if unit.ID != uuid.Nil || unit.ConversionFactor != 1 {
			continue
		}
		if err := insertProductUnit(ctx, queries, unit, by); err != nil {
			return err
		}
	}
	return nil
}

// insertProductUnit gives a new unit a UUIDv7 and stores it.
func insertProductUnit(ctx context.Context, queries *store.Queries, unit *domain.ProductUnit, by *uuid.UUID) error {
	unitID, err := ids.New()
	if err != nil {
		return err
	}
	unit.ID = unitID
	if _, err := queries.InsertProductUnit(ctx, insertProductUnitParams(*unit, by)); err != nil {
		return unitStoreError(err, unit.UnitID)
	}
	return nil
}

// checkUnitOwnership rejects a unit id that belongs to another product (or
// appears twice), so a request cannot edit a row it does not own.
func checkUnitOwnership(current, proposed []domain.ProductUnit) error {
	owned := make(map[uuid.UUID]bool, len(current))
	for _, unit := range current {
		owned[unit.ID] = true
	}
	seen := make(map[uuid.UUID]bool, len(proposed))
	for _, unit := range proposed {
		if unit.ID == uuid.Nil {
			continue
		}
		if !owned[unit.ID] {
			return domain.ErrValidation("units", "unit "+unit.ID.String()+" does not belong to this product")
		}
		if seen[unit.ID] {
			return domain.ErrValidation("units", "unit "+unit.ID.String()+" appears twice")
		}
		seen[unit.ID] = true
	}
	return nil
}

// productAction reports whether an update also deactivated the product, so the
// audit trail shows a deactivation and not only a field change.
func productAction(before, after bool) string {
	if before && !after {
		return domain.ActionDeactivate
	}
	return domain.ActionUpdate
}
