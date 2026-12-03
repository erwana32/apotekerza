package app

import (
	"context"

	"github.com/jackc/pgx/v5"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/masterdata/store"
	"github.com/erwana32/apotekerza/internal/masterdata/store/gen"
	"github.com/erwana32/apotekerza/internal/platform/db"
	"github.com/erwana32/apotekerza/internal/platform/ids"
)

// CreateProductCategory adds an entry to the master of the actor's company. The name is
// trimmed and unique per company case-insensitively; the entry starts active.
func (s *Service) CreateProductCategory(ctx context.Context, actor Actor, in MasterInput) (domain.ProductCategory, error) {
	entryID, err := ids.New()
	if err != nil {
		return domain.ProductCategory{}, asDomainError(err)
	}
	entry := domain.ProductCategory{MasterRecord: domain.MasterRecord{
		ID:        entryID,
		CompanyID: actor.CompanyID,
		Name:      domain.NormalizeMasterName(in.Name),
		IsActive:  true,
	}}
	if err := domain.ValidateProductCategory(entry); err != nil {
		return domain.ProductCategory{}, err
	}

	err = db.WithTx(ctx, s.pool, func(ctx context.Context, tx pgx.Tx) error {
		created, err := store.New(tx).InsertProductCategory(ctx, gen.InsertProductCategoryParams{
			ID:        entry.ID,
			CompanyID: entry.CompanyID,
			Name:      entry.Name,
			IsActive:  entry.IsActive,
			CreatedBy: actor.userID(),
			UpdatedBy: actor.userID(),
		})
		if err != nil {
			return productCategoryStoreError(err)
		}

		entry.CreatedAt = created.CreatedAt
		entry.CreatedBy = actor.ref()
		entry.UpdatedAt = created.UpdatedAt
		entry.UpdatedBy = actor.ref()
		return s.recordAudit(ctx, tx, AuditEvent{
			CompanyID:   actor.CompanyID,
			ActorUserID: actor.userID(),
			Action:      domain.ActionCreate,
			Entity:      domain.EntityProductCategory,
			EntityID:    &entry.ID,
			Changes:     masterAuditChanges(domain.MasterRecord{}, entry.MasterRecord),
		})
	})
	if err != nil {
		return domain.ProductCategory{}, asDomainError(err)
	}
	return entry, nil
}
