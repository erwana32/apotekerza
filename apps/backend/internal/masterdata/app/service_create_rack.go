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

// CreateRack adds a rack to the actor's company. The name is trimmed and unique
// per company case-insensitively; the rack starts active and has no warehouse.
func (s *Service) CreateRack(ctx context.Context, actor Actor, in MasterInput) (domain.Rack, error) {
	rackID, err := ids.New()
	if err != nil {
		return domain.Rack{}, asDomainError(err)
	}
	rack := domain.Rack{MasterRecord: domain.MasterRecord{
		ID:        rackID,
		CompanyID: actor.CompanyID,
		Name:      domain.NormalizeMasterName(in.Name),
		IsActive:  true,
	}}
	if err := domain.ValidateRack(rack); err != nil {
		return domain.Rack{}, err
	}

	err = db.WithTx(ctx, s.pool, func(ctx context.Context, tx pgx.Tx) error {
		created, err := store.New(tx).InsertRack(ctx, gen.InsertRackParams{
			ID:        rack.ID,
			CompanyID: rack.CompanyID,
			Name:      rack.Name,
			IsActive:  rack.IsActive,
			CreatedBy: actor.userID(),
			UpdatedBy: actor.userID(),
		})
		if err != nil {
			return rackStoreError(err)
		}
		rack.CreatedAt = created.CreatedAt
		rack.CreatedBy = actor.ref()
		rack.UpdatedAt = created.UpdatedAt
		rack.UpdatedBy = actor.ref()
		return s.recordAudit(ctx, tx, AuditEvent{
			CompanyID:   actor.CompanyID,
			ActorUserID: actor.userID(),
			Action:      domain.ActionCreate,
			Entity:      domain.EntityRack,
			EntityID:    &rack.ID,
			Changes:     masterAuditChanges(domain.MasterRecord{}, rack.MasterRecord),
		})
	})
	if err != nil {
		return domain.Rack{}, asDomainError(err)
	}
	return rack, nil
}

// rackStoreError maps store sentinels to the module's domain errors.
func rackStoreError(err error) error {
	switch {
	case errors.Is(err, store.ErrRackNotFound):
		return domain.ErrRackNotFound
	case errors.Is(err, store.ErrRackNameTaken):
		return domain.ErrRackNameTaken
	}
	return err
}
