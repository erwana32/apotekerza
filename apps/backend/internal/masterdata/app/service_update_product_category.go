package app

import (
	"context"
	"errors"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/masterdata/store"
	"github.com/erwana32/apotekerza/internal/masterdata/store/gen"
	"github.com/erwana32/apotekerza/internal/platform/db"
)

// UpdateProductCategory renames the entry and sets its active flag, and audits what moved.
// Every link from a product keeps pointing at the entry, so a rename shows on all
// of them. Deactivating (IsActive false) hides the entry from new assignments but
// leaves it on the products that already have it; it is never deleted.
func (s *Service) UpdateProductCategory(ctx context.Context, actor Actor, entryID uuid.UUID, in MasterInput) (domain.ProductCategory, error) {
	proposed := domain.ProductCategory{MasterRecord: domain.MasterRecord{
		ID:        entryID,
		CompanyID: actor.CompanyID,
		Name:      domain.NormalizeMasterName(in.Name),
		IsActive:  in.IsActive,
	}}
	if err := domain.ValidateProductCategory(proposed); err != nil {
		return domain.ProductCategory{}, err
	}

	var updated domain.ProductCategory
	err := db.WithTx(ctx, s.pool, func(ctx context.Context, tx pgx.Tx) error {
		queries := store.New(tx)
		before, err := queries.GetProductCategoryByID(ctx, entryID, actor.CompanyID)
		if err != nil {
			return productCategoryStoreError(err)
		}

		stored, err := queries.UpdateProductCategory(ctx, gen.UpdateProductCategoryParams{
			ID:        entryID,
			CompanyID: actor.CompanyID,
			Name:      proposed.Name,
			IsActive:  proposed.IsActive,
			UpdatedBy: actor.userID(),
		})
		if err != nil {
			return productCategoryStoreError(err)
		}

		updated = stored
		updated.CreatedBy = before.CreatedBy
		updated.UpdatedBy = actor.ref()
		return s.recordAudit(ctx, tx, AuditEvent{
			CompanyID:   actor.CompanyID,
			ActorUserID: actor.userID(),
			Action:      masterAction(before.IsActive, updated.IsActive),
			Entity:      domain.EntityProductCategory,
			EntityID:    &updated.ID,
			Changes:     masterAuditChanges(before.MasterRecord, updated.MasterRecord),
		})
	})
	if err != nil {
		return domain.ProductCategory{}, asDomainError(err)
	}
	return updated, nil
}

// productCategoryStoreError maps a store sentinel to the module's domain error.
func productCategoryStoreError(err error) error {
	switch {
	case errors.Is(err, store.ErrProductCategoryNotFound):
		return domain.ErrProductCategoryNotFound
	case errors.Is(err, store.ErrProductCategoryNameTaken):
		return domain.ErrProductCategoryNameTaken
	}
	return err
}
