package app

import (
	"context"
	"errors"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/shopspring/decimal"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/masterdata/store"
	"github.com/erwana32/apotekerza/internal/masterdata/store/gen"
	"github.com/erwana32/apotekerza/internal/platform/db"
	"github.com/erwana32/apotekerza/internal/platform/ids"
	"github.com/erwana32/apotekerza/internal/platform/money"
)

// TaxRuleInput is the editable part of a tax rule. The rate is the percent the
// user types (11.00 for 11%), never a fraction.
type TaxRuleInput struct {
	Name        string
	RatePercent decimal.Decimal
	IsActive    bool
}

// taxRuleStoreError maps a store sentinel to the module's domain error.
func taxRuleStoreError(err error) error {
	switch {
	case errors.Is(err, store.ErrTaxRuleNotFound):
		return domain.ErrTaxRuleNotFound
	case errors.Is(err, store.ErrTaxRuleNameTaken):
		return domain.ErrTaxRuleNameTaken
	}
	return err
}

// CreateTaxRule creates a VAT rule. The name is unique case-insensitively; no
// rule is seeded, because which products are taxable is Needs APJ confirmation.
func (s *Service) CreateTaxRule(ctx context.Context, actor Actor, in TaxRuleInput) (domain.TaxRule, error) {
	taxRuleID, err := ids.New()
	if err != nil {
		return domain.TaxRule{}, asDomainError(err)
	}
	rule := domain.TaxRule{
		ID:          taxRuleID,
		Name:        strings.TrimSpace(in.Name),
		RatePercent: in.RatePercent,
		IsActive:    in.IsActive,
	}
	if err := domain.ValidateTaxRule(rule); err != nil {
		return domain.TaxRule{}, err
	}

	err = db.WithTx(ctx, s.pool, func(ctx context.Context, tx pgx.Tx) error {
		created, err := store.New(tx).InsertTaxRule(ctx, gen.InsertTaxRuleParams{
			ID:          rule.ID,
			Name:        rule.Name,
			RatePercent: rule.RatePercent,
			IsActive:    rule.IsActive,
			CreatedBy:   actor.userID(),
			UpdatedBy:   actor.userID(),
		})
		if err != nil {
			return taxRuleStoreError(err)
		}

		rule.CreatedAt = created.CreatedAt
		rule.CreatedBy = actor.ref()
		rule.UpdatedAt = created.UpdatedAt
		rule.UpdatedBy = actor.ref()
		return s.recordAudit(ctx, tx, AuditEvent{
			CompanyID:   actor.CompanyID,
			ActorUserID: actor.userID(),
			Action:      domain.ActionCreate,
			Entity:      domain.EntityTaxRule,
			EntityID:    &rule.ID,
			Changes:     taxRuleAuditChanges(domain.TaxRule{}, rule),
		})
	})
	if err != nil {
		return domain.TaxRule{}, asDomainError(err)
	}
	return rule, nil
}

// taxRuleAuditChanges describes what changed between two tax rules.
func taxRuleAuditChanges(before, after domain.TaxRule) map[string]any {
	changes := map[string]any{}
	change(changes, "name", before.Name, after.Name)
	diffDecimal(changes, "ratePercent", &before.RatePercent, &after.RatePercent, money.MoneyScale)
	change(changes, "isActive", before.IsActive, after.IsActive)
	return changes
}
