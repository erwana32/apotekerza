package store

import (
	"context"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/masterdata/store/gen"
)

var (
	// ErrTaxRuleNotFound is returned when no tax rule matches the lookup.
	ErrTaxRuleNotFound = errors.New("masterdata: tax rule not found")
	// ErrTaxRuleNameTaken is returned when a tax rule with that name exists
	// (case-insensitively).
	ErrTaxRuleNameTaken = errors.New("masterdata: tax rule name already exists")
)

// GetTaxRuleByID fetches a tax rule. A missing row is ErrTaxRuleNotFound.
func (q *Queries) GetTaxRuleByID(ctx context.Context, id uuid.UUID) (domain.TaxRule, error) {
	row, err := q.Queries.GetTaxRuleByID(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.TaxRule{}, fmt.Errorf("store: tax rule %s: %w", id, ErrTaxRuleNotFound)
	}
	if err != nil {
		return domain.TaxRule{}, fmt.Errorf("store: get tax rule by id: %w", err)
	}
	return taxRuleFromRow(row.MasterdataTaxRule, row.CreatedByName, row.UpdatedByName), nil
}

// ListTaxRules returns every tax rule ordered by name. The set is small
// configuration data, so it is not paginated.
func (q *Queries) ListTaxRules(ctx context.Context) ([]domain.TaxRule, error) {
	rows, err := q.Queries.ListTaxRules(ctx)
	if err != nil {
		return nil, fmt.Errorf("store: list tax rules: %w", err)
	}
	rules := make([]domain.TaxRule, 0, len(rows))
	for _, row := range rows {
		rules = append(rules, taxRuleFromRow(row.MasterdataTaxRule, row.CreatedByName, row.UpdatedByName))
	}
	return rules, nil
}

// InsertTaxRule creates a tax rule and maps a duplicate name to
// ErrTaxRuleNameTaken.
func (q *Queries) InsertTaxRule(ctx context.Context, params gen.InsertTaxRuleParams) (domain.TaxRule, error) {
	row, err := q.Queries.InsertTaxRule(ctx, params)
	if isUniqueViolation(err, "masterdata_tax_rules_name_key") {
		return domain.TaxRule{}, fmt.Errorf("store: %w", ErrTaxRuleNameTaken)
	}
	if err != nil {
		return domain.TaxRule{}, fmt.Errorf("store: insert tax rule: %w", err)
	}
	return taxRuleFromRow(row, nil, nil), nil
}

// UpdateTaxRule writes every editable column and returns the stored row.
func (q *Queries) UpdateTaxRule(ctx context.Context, params gen.UpdateTaxRuleParams) (domain.TaxRule, error) {
	row, err := q.Queries.UpdateTaxRule(ctx, params)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.TaxRule{}, fmt.Errorf("store: tax rule %s: %w", params.ID, ErrTaxRuleNotFound)
	}
	if isUniqueViolation(err, "masterdata_tax_rules_name_key") {
		return domain.TaxRule{}, fmt.Errorf("store: %w", ErrTaxRuleNameTaken)
	}
	if err != nil {
		return domain.TaxRule{}, fmt.Errorf("store: update tax rule: %w", err)
	}
	return taxRuleFromRow(row, nil, nil), nil
}

// taxRuleFromRow converts a stored row to the domain type.
func taxRuleFromRow(row gen.MasterdataTaxRule, createdByName, updatedByName *string) domain.TaxRule {
	return domain.TaxRule{
		ID:          row.ID,
		Name:        row.Name,
		RatePercent: row.RatePercent,
		IsActive:    row.IsActive,
		CreatedAt:   row.CreatedAt,
		CreatedBy:   userRefFromRow(row.CreatedBy, createdByName),
		UpdatedAt:   row.UpdatedAt,
		UpdatedBy:   userRefFromRow(row.UpdatedBy, updatedByName),
	}
}
