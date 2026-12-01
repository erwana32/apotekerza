package app

import (
	"context"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/masterdata/store"
)

// GetTaxRule returns one tax rule.
func (s *Service) GetTaxRule(ctx context.Context, taxRuleID uuid.UUID) (domain.TaxRule, error) {
	rule, err := store.New(s.pool).GetTaxRuleByID(ctx, taxRuleID)
	if err != nil {
		return domain.TaxRule{}, asDomainError(taxRuleStoreError(err))
	}
	return rule, nil
}

// ListTaxRules returns every tax rule, ordered by name. The set is small
// configuration data, so it is not paged.
func (s *Service) ListTaxRules(ctx context.Context) ([]domain.TaxRule, error) {
	rules, err := store.New(s.pool).ListTaxRules(ctx)
	if err != nil {
		return nil, asDomainError(err)
	}
	return rules, nil
}
