package domain

import "github.com/google/uuid"

// MaxCategoriesPerProduct is how many categories one product may have (decided
// by the developer on 2026-12-03).
const MaxCategoriesPerProduct = 3

// ProductCategory is an entry of the category master (Kategori produk): a name
// and an active flag. It is deactivated, never deleted; a product that already
// has an inactive category keeps it.
type ProductCategory struct {
	MasterRecord
}

// CategoryRef is a category as a product shows it: the id and the current name.
type CategoryRef struct {
	ID   uuid.UUID
	Name string
}

// ValidateProductCategory enforces the name rule.
func ValidateProductCategory(c ProductCategory) error {
	return ValidateMasterName(c.Name)
}

// ValidateCategoryIDs enforces the shape of a product's category set: at most
// MaxCategoriesPerProduct and no id twice. Whether the ids exist and are active
// needs the database and is checked by the service.
func ValidateCategoryIDs(categoryIDs []uuid.UUID) error {
	seen := make(map[uuid.UUID]bool, len(categoryIDs))
	for _, id := range categoryIDs {
		if id == uuid.Nil {
			return ErrValidation("categoryIds", "must not contain an empty id")
		}
		if seen[id] {
			return ErrValidation("categoryIds", "must not contain the same category twice")
		}
		seen[id] = true
	}
	if len(categoryIDs) > MaxCategoriesPerProduct {
		return ErrProductCategoryLimitExceeded
	}
	return nil
}
