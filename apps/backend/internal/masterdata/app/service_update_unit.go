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

// UpdateUnit renames the entry and sets its active flag, and audits what moved.
// Every link from a product keeps pointing at the entry, so a rename shows on all
// of them. Deactivating (IsActive false) hides the entry from new assignments but
// leaves it on the products that already have it; it is never deleted.
func (s *Service) UpdateUnit(ctx context.Context, actor Actor, entryID uuid.UUID, in MasterInput) (domain.Unit, error) {
	proposed := domain.Unit{MasterRecord: domain.MasterRecord{
		ID:        entryID,
		CompanyID: actor.CompanyID,
		Name:      domain.NormalizeMasterName(in.Name),
		IsActive:  in.IsActive,
	}}
	if err := domain.ValidateUnit(proposed); err != nil {
		return domain.Unit{}, err
	}

	var updated domain.Unit
	err := db.WithTx(ctx, s.pool, func(ctx context.Context, tx pgx.Tx) error {
		queries := store.New(tx)
		before, err := queries.GetUnitByID(ctx, entryID, actor.CompanyID)
		if err != nil {
			return unitMasterStoreError(err)
		}

		stored, err := queries.UpdateUnit(ctx, gen.UpdateUnitParams{
			ID:        entryID,
			CompanyID: actor.CompanyID,
			Name:      proposed.Name,
			IsActive:  proposed.IsActive,
			UpdatedBy: actor.userID(),
		})
		if err != nil {
			return unitMasterStoreError(err)
		}

		updated = stored
		updated.CreatedBy = before.CreatedBy
		updated.UpdatedBy = actor.ref()
		return s.recordAudit(ctx, tx, AuditEvent{
			CompanyID:   actor.CompanyID,
			ActorUserID: actor.userID(),
			Action:      masterAction(before.IsActive, updated.IsActive),
			Entity:      domain.EntityUnit,
			EntityID:    &updated.ID,
			Changes:     masterAuditChanges(before.MasterRecord, updated.MasterRecord),
		})
	})
	if err != nil {
		return domain.Unit{}, asDomainError(err)
	}
	return updated, nil
}

// unitMasterStoreError maps a store sentinel to the module's domain error.
func unitMasterStoreError(err error) error {
	switch {
	case errors.Is(err, store.ErrMasterUnitNotFound):
		return domain.ErrUnitNotFound
	case errors.Is(err, store.ErrMasterUnitNameTaken):
		return domain.ErrUnitNameTaken
	}
	return err
}
