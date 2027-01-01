package app

import (
	"context"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/masterdata/store"
	"github.com/erwana32/apotekerza/internal/masterdata/store/gen"
)

// GeneralSettings is the values of "Pengaturan > Umum" that apply to a company.
type GeneralSettings struct {
	BlockReceiptNearExpiry bool
	ReceiptMinExpiryMonths int
	BlockSaleNearExpiry    bool
	SaleMinExpiryMonths    int
	// DefaultTaxRuleID is nil when new products start without a tax rule.
	DefaultTaxRuleID *uuid.UUID
}

// GetGeneralSettings returns the general settings that apply to the company.
func (s *Service) GetGeneralSettings(ctx context.Context, companyID uuid.UUID) (GeneralSettings, error) {
	settings, err := readGeneralSettings(ctx, store.New(s.pool), companyID)
	if err != nil {
		return GeneralSettings{}, asDomainError(err)
	}
	return settings, nil
}

// readGeneralSettings resolves the saved rows of the company over the defaults of
// the code (ADR-0011). Only the 'all' platform is read so far. A stored value the
// definition no longer accepts counts as not set.
func readGeneralSettings(ctx context.Context, queries *store.Queries, companyID uuid.UUID) (GeneralSettings, error) {
	rows, err := queries.ListSettings(ctx, gen.ListSettingsParams{
		CompanyID:    companyID,
		SettingGroup: domain.SettingGroupGeneral,
		Platform:     string(domain.PlatformAll),
	})
	if err != nil {
		return GeneralSettings{}, err
	}
	saved := make(map[string]string, len(rows))
	for _, row := range rows {
		saved[row.MsSetting.SettingName] = row.MsSetting.SettingValue
	}
	flag := func(d domain.SettingDefinition) bool {
		if value, err := d.Bool(saved[d.Name]); err == nil {
			return value
		}
		value, _ := d.Bool(d.Default)
		return value
	}
	number := func(d domain.SettingDefinition) int {
		if value, err := d.Int(saved[d.Name]); err == nil {
			return value
		}
		value, _ := d.Int(d.Default)
		return value
	}
	var taxRuleID *uuid.UUID
	if id, err := uuid.Parse(saved[domain.SettingDefaultTaxRuleID.Name]); err == nil {
		taxRuleID = &id
	}
	return GeneralSettings{
		DefaultTaxRuleID:       taxRuleID,
		BlockReceiptNearExpiry: flag(domain.SettingBlockReceiptNearExpiry),
		ReceiptMinExpiryMonths: number(domain.SettingReceiptMinExpiryMonths),
		BlockSaleNearExpiry:    flag(domain.SettingBlockSaleNearExpiry),
		SaleMinExpiryMonths:    number(domain.SettingSaleMinExpiryMonths),
	}, nil
}
