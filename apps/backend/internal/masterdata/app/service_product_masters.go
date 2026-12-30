package app

import (
	"context"
	"errors"
	"sort"
	"strings"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/masterdata/store"
)

// resolveProductMasters checks the category and unit ids of a product request
// against the masters of the actor's company and returns what the product shows:
// its categories (id and current name, ordered by name) and the unit names, which
// it also writes into units.
//
// An unknown id, or one of another company, is NOT_FOUND. An inactive entry is
// INACTIVE unless the product already has it (heldCategories, heldUnits), so a
// product keeps an entry that was deactivated after it was assigned, and saving
// the product does not force the user to remove it.
func resolveProductMasters(
	ctx context.Context,
	queries *store.Queries,
	companyID uuid.UUID,
	categoryIDs []uuid.UUID,
	units []domain.ProductUnit,
	heldCategories, heldUnits map[uuid.UUID]bool,
) ([]domain.CategoryRef, error) {
	categories := make([]domain.CategoryRef, 0, len(categoryIDs))
	if len(categoryIDs) > 0 {
		found, err := queries.ProductCategoriesForCheck(ctx, companyID, categoryIDs)
		if err != nil {
			return nil, err
		}
		byID := make(map[uuid.UUID]domain.MasterRef, len(found))
		for _, ref := range found {
			byID[ref.ID] = ref
		}
		for _, id := range categoryIDs {
			ref, ok := byID[id]
			if !ok {
				return nil, domain.ErrProductCategoryNotFound.WithDetail("categoryId", id.String())
			}
			if !ref.IsActive && !heldCategories[id] {
				return nil, domain.ErrProductCategoryInactive.WithDetail("categoryId", id.String())
			}
			categories = append(categories, domain.CategoryRef{ID: ref.ID, Name: ref.Name})
		}
		sortCategories(categories)
	}

	unitIDs := make([]uuid.UUID, 0, len(units))
	for _, unit := range units {
		unitIDs = append(unitIDs, unit.UnitID)
	}
	found, err := queries.UnitsForCheck(ctx, companyID, unitIDs)
	if err != nil {
		return nil, err
	}
	byID := make(map[uuid.UUID]domain.MasterRef, len(found))
	for _, ref := range found {
		byID[ref.ID] = ref
	}
	for i := range units {
		ref, ok := byID[units[i].UnitID]
		if !ok {
			return nil, domain.ErrUnitNotFound.WithDetail("unitId", units[i].UnitID.String())
		}
		if !ref.IsActive && !heldUnits[units[i].UnitID] {
			return nil, domain.ErrUnitInactive.WithDetail("unitId", units[i].UnitID.String())
		}
		units[i].Name = ref.Name
	}
	return categories, nil
}

// resolveProductRack checks a product's rackId against the rack master of the
// actor's company. An unknown id, or one of another company, is RACK_NOT_FOUND;
// an inactive rack is RACK_INACTIVE unless the product already has it. A nil
// rackId clears the assignment.
func resolveProductRack(
	ctx context.Context,
	queries *store.Queries,
	companyID uuid.UUID,
	rackID *uuid.UUID,
	heldRackID *uuid.UUID,
) (*domain.RackRef, error) {
	if rackID == nil {
		return nil, nil
	}
	rack, err := queries.GetRackByID(ctx, *rackID, companyID)
	if err != nil {
		if errors.Is(err, store.ErrRackNotFound) {
			return nil, domain.ErrRackNotFound.WithDetail("rackId", rackID.String())
		}
		return nil, err
	}
	if !rack.IsActive && (heldRackID == nil || *heldRackID != *rackID) {
		return nil, domain.ErrRackInactive.WithDetail("rackId", rackID.String())
	}
	return &domain.RackRef{ID: rack.ID, Name: rack.Name}, nil
}

// sortCategories orders categories by name (case-insensitively), then id, the same
// order a read returns them in.
func sortCategories(categories []domain.CategoryRef) {
	sort.SliceStable(categories, func(i, j int) bool {
		a, b := strings.ToLower(categories[i].Name), strings.ToLower(categories[j].Name)
		if a != b {
			return a < b
		}
		return categories[i].ID.String() < categories[j].ID.String()
	})
}

// categoryIDsOf returns the ids of a category list, in order.
func categoryIDsOf(categories []domain.CategoryRef) []uuid.UUID {
	ids := make([]uuid.UUID, 0, len(categories))
	for _, category := range categories {
		ids = append(ids, category.ID)
	}
	return ids
}

// heldCategoryIDs is the set of category ids a product already has.
func heldCategoryIDs(categories []domain.CategoryRef) map[uuid.UUID]bool {
	held := make(map[uuid.UUID]bool, len(categories))
	for _, category := range categories {
		held[category.ID] = true
	}
	return held
}

// heldUnitIDs is the set of unit-master ids a product already uses.
func heldUnitIDs(units []domain.ProductUnit) map[uuid.UUID]bool {
	held := make(map[uuid.UUID]bool, len(units))
	for _, unit := range units {
		held[unit.UnitID] = true
	}
	return held
}

// categoryNames lists the names of a category set in the order given, never nil,
// so an audit diff between an empty and a missing set is not a change.
func categoryNames(categories []domain.CategoryRef) []string {
	names := make([]string, 0, len(categories))
	for _, category := range categories {
		names = append(names, category.Name)
	}
	return names
}
