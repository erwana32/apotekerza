package app

import (
	"context"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/masterdata/store"
	"github.com/erwana32/apotekerza/internal/masterdata/store/gen"
	"github.com/erwana32/apotekerza/internal/platform/db"
)

// UpdateWarehouse replaces the name, head, and active flag and audits what
// moved. isDefault is read-only: it is carried from the stored row so the domain
// rule rejects deactivating the default with DEFAULT_WAREHOUSE_REQUIRED. A
// warehouse is deactivated, never deleted.
func (s *Service) UpdateWarehouse(ctx context.Context, actor Actor, warehouseID uuid.UUID, in WarehouseInput) (domain.Warehouse, error) {
	var updated domain.Warehouse
	err := db.WithTx(ctx, s.pool, func(ctx context.Context, tx pgx.Tx) error {
		queries := store.New(tx)
		before, err := queries.GetWarehouseByID(ctx, warehouseID, actor.CompanyID)
		if err != nil {
			return warehouseStoreError(err)
		}
		proposed := domain.Warehouse{
			MasterRecord: domain.MasterRecord{
				ID:        warehouseID,
				CompanyID: actor.CompanyID,
				Name:      domain.NormalizeMasterName(in.Name),
				IsActive:  in.IsActive,
			},
			HeadName:  domain.NormalizeHeadName(in.HeadName),
			IsDefault: before.IsDefault,
		}
		if err := domain.ValidateWarehouse(proposed); err != nil {
			return err
		}

		stored, err := queries.UpdateWarehouse(ctx, gen.UpdateWarehouseParams{
			ID:        warehouseID,
			CompanyID: actor.CompanyID,
			Name:      proposed.Name,
			HeadName:  proposed.HeadName,
			IsActive:  proposed.IsActive,
			UpdatedBy: actor.userID(),
		})
		if err != nil {
			return warehouseStoreError(err)
		}
		updated = stored
		updated.CreatedBy = before.CreatedBy
		updated.UpdatedBy = actor.ref()
		return s.recordAudit(ctx, tx, AuditEvent{
			CompanyID:   actor.CompanyID,
			ActorUserID: actor.userID(),
			Action:      masterAction(before.IsActive, updated.IsActive),
			Entity:      domain.EntityWarehouse,
			EntityID:    &updated.ID,
			Changes:     warehouseAuditChanges(before, updated),
		})
	})
	if err != nil {
		return domain.Warehouse{}, asDomainError(err)
	}
	return updated, nil
}
