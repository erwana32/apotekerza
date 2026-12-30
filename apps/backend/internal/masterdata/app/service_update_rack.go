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

// UpdateRack renames the rack and sets its active flag, and audits what moved.
// A deactivated rack stays on every product that already has it; it is never
// deleted.
func (s *Service) UpdateRack(ctx context.Context, actor Actor, rackID uuid.UUID, in MasterInput) (domain.Rack, error) {
	proposed := domain.Rack{MasterRecord: domain.MasterRecord{
		ID:        rackID,
		CompanyID: actor.CompanyID,
		Name:      domain.NormalizeMasterName(in.Name),
		IsActive:  in.IsActive,
	}}
	if err := domain.ValidateRack(proposed); err != nil {
		return domain.Rack{}, err
	}

	var updated domain.Rack
	err := db.WithTx(ctx, s.pool, func(ctx context.Context, tx pgx.Tx) error {
		queries := store.New(tx)
		before, err := queries.GetRackByID(ctx, rackID, actor.CompanyID)
		if err != nil {
			return rackStoreError(err)
		}
		stored, err := queries.UpdateRack(ctx, gen.UpdateRackParams{
			ID:        rackID,
			CompanyID: actor.CompanyID,
			Name:      proposed.Name,
			IsActive:  proposed.IsActive,
			UpdatedBy: actor.userID(),
		})
		if err != nil {
			return rackStoreError(err)
		}
		updated = stored
		updated.CreatedBy = before.CreatedBy
		updated.UpdatedBy = actor.ref()
		return s.recordAudit(ctx, tx, AuditEvent{
			CompanyID:   actor.CompanyID,
			ActorUserID: actor.userID(),
			Action:      masterAction(before.IsActive, updated.IsActive),
			Entity:      domain.EntityRack,
			EntityID:    &updated.ID,
			Changes:     masterAuditChanges(before.MasterRecord, updated.MasterRecord),
		})
	})
	if err != nil {
		return domain.Rack{}, asDomainError(err)
	}
	return updated, nil
}
