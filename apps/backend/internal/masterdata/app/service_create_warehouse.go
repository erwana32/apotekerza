package app

import (
	"context"
	"errors"

	"github.com/jackc/pgx/v5"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/masterdata/store"
	"github.com/erwana32/apotekerza/internal/masterdata/store/gen"
	"github.com/erwana32/apotekerza/internal/platform/db"
	"github.com/erwana32/apotekerza/internal/platform/ids"
)

// CreateWarehouse adds a warehouse to the actor's company. The name is trimmed
// and unique per company case-insensitively; the head is optional. A warehouse
// created through the API is never the default: the seed creates the default
// per company and changing it is an app-code operation.
func (s *Service) CreateWarehouse(ctx context.Context, actor Actor, in WarehouseInput) (domain.Warehouse, error) {
	warehouseID, err := ids.New()
	if err != nil {
		return domain.Warehouse{}, asDomainError(err)
	}
	warehouse := domain.Warehouse{
		MasterRecord: domain.MasterRecord{
			ID:        warehouseID,
			CompanyID: actor.CompanyID,
			Name:      domain.NormalizeMasterName(in.Name),
			IsActive:  true,
		},
		HeadName:  domain.NormalizeHeadName(in.HeadName),
		IsDefault: false,
	}
	if err := domain.ValidateWarehouse(warehouse); err != nil {
		return domain.Warehouse{}, err
	}

	err = db.WithTx(ctx, s.pool, func(ctx context.Context, tx pgx.Tx) error {
		created, err := store.New(tx).InsertWarehouse(ctx, gen.InsertWarehouseParams{
			ID:        warehouse.ID,
			CompanyID: warehouse.CompanyID,
			Name:      warehouse.Name,
			HeadName:  warehouse.HeadName,
			IsActive:  warehouse.IsActive,
			IsDefault: warehouse.IsDefault,
			CreatedBy: actor.userID(),
			UpdatedBy: actor.userID(),
		})
		if err != nil {
			return warehouseStoreError(err)
		}
		warehouse.CreatedAt = created.CreatedAt
		warehouse.CreatedBy = actor.ref()
		warehouse.UpdatedAt = created.UpdatedAt
		warehouse.UpdatedBy = actor.ref()
		return s.recordAudit(ctx, tx, AuditEvent{
			CompanyID:   actor.CompanyID,
			ActorUserID: actor.userID(),
			Action:      domain.ActionCreate,
			Entity:      domain.EntityWarehouse,
			EntityID:    &warehouse.ID,
			Changes:     warehouseAuditChanges(domain.Warehouse{}, warehouse),
		})
	})
	if err != nil {
		return domain.Warehouse{}, asDomainError(err)
	}
	return warehouse, nil
}

// warehouseStoreError maps store sentinels to the module's domain errors.
func warehouseStoreError(err error) error {
	switch {
	case errors.Is(err, store.ErrWarehouseNotFound):
		return domain.ErrWarehouseNotFound
	case errors.Is(err, store.ErrWarehouseNameTaken):
		return domain.ErrWarehouseNameTaken
	case errors.Is(err, store.ErrDefaultWarehouseRequired):
		return domain.ErrDefaultWarehouseRequired
	}
	return err
}
