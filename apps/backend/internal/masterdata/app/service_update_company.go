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

// UpdateCompany replaces the editable fields of a company and audits what moved.
// The licence number (SIA) and the APJ identity (name, SIPA, STRA) are the
// pharmacy's identity on printed documents; confirmed documents keep their own
// snapshot, so changing them here never rewrites history (ADR-0010).
func (s *Service) UpdateCompany(ctx context.Context, actor Actor, companyID uuid.UUID, in CompanyInput) (domain.Company, error) {
	proposed := in.normalized().toDomain(companyID)
	if err := domain.ValidateCompany(proposed); err != nil {
		return domain.Company{}, err
	}

	var updated domain.Company
	err := db.WithTx(ctx, s.pool, func(ctx context.Context, tx pgx.Tx) error {
		queries := store.New(tx)
		before, err := queries.GetCompanyByID(ctx, companyID)
		if err != nil {
			return companyStoreError(err)
		}

		stored, err := queries.UpdateCompany(ctx, gen.UpdateCompanyParams{
			ID:                   proposed.ID,
			Name:                 proposed.Name,
			LicenceNumber:        proposed.LicenceNumber,
			PharmacistInCharge:   proposed.PharmacistInCharge,
			PharmacistSipaNumber: proposed.PharmacistSIPANumber,
			PharmacistStraNumber: proposed.PharmacistSTRANumber,
			Address:              proposed.Address,
			Phone:                proposed.Phone,
			Email:                proposed.Email,
			IsActive:             proposed.IsActive,
			UpdatedBy:            actor.userID(),
		})
		if err != nil {
			return companyStoreError(err)
		}

		updated = stored
		updated.CreatedBy = before.CreatedBy
		updated.UpdatedBy = actor.ref()
		action := domain.ActionUpdate
		if before.IsActive && !updated.IsActive {
			action = domain.ActionDeactivate
		}
		return s.recordAudit(ctx, tx, AuditEvent{
			CompanyID:   updated.ID,
			ActorUserID: actor.userID(),
			Action:      action,
			Entity:      domain.EntityCompany,
			EntityID:    &updated.ID,
			Changes:     companyAuditChanges(before, updated),
		})
	})
	if err != nil {
		return domain.Company{}, asDomainError(err)
	}
	return updated, nil
}
