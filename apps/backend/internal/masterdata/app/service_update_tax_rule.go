package app

import (
	"context"
	"strings"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/masterdata/store"
	"github.com/erwana32/apotekerza/internal/masterdata/store/gen"
	"github.com/erwana32/apotekerza/internal/platform/db"
)

// UpdateTaxRule replaces the editable fields and audits what moved. The rate is
// never copied onto a product: changing the rule changes the rate everywhere.
// Deactivating means IsActive false; a rule is never deleted.
func (s *Service) UpdateTaxRule(ctx context.Context, actor Actor, taxRuleID uuid.UUID, in TaxRuleInput) (domain.TaxRule, error) {
	proposed := domain.TaxRule{
		ID:          taxRuleID,
		Name:        strings.TrimSpace(in.Name),
		RatePercent: in.RatePercent,
		IsActive:    in.IsActive,
	}
	if err := domain.ValidateTaxRule(proposed); err != nil {
		return domain.TaxRule{}, err
	}

	var updated domain.TaxRule
	err := db.WithTx(ctx, s.pool, func(ctx context.Context, tx pgx.Tx) error {
		queries := store.New(tx)
		before, err := queries.GetTaxRuleByID(ctx, taxRuleID)
		if err != nil {
			return taxRuleStoreError(err)
		}

		stored, err := queries.UpdateTaxRule(ctx, gen.UpdateTaxRuleParams{
			ID:          proposed.ID,
			Name:        proposed.Name,
			RatePercent: proposed.RatePercent,
			IsActive:    proposed.IsActive,
			UpdatedBy:   actor.userID(),
		})
		if err != nil {
			return taxRuleStoreError(err)
		}

		updated = stored
		updated.CreatedBy = before.CreatedBy
		updated.UpdatedBy = actor.ref()
		action := domain.ActionUpdate
		if before.IsActive && !updated.IsActive {
			action = domain.ActionDeactivate
		}
		return s.recordAudit(ctx, tx, AuditEvent{
			CompanyID:   actor.CompanyID,
			ActorUserID: actor.userID(),
			Action:      action,
			Entity:      domain.EntityTaxRule,
			EntityID:    &updated.ID,
			Changes:     taxRuleAuditChanges(before, updated),
		})
	})
	if err != nil {
		return domain.TaxRule{}, asDomainError(err)
	}
	return updated, nil
}
