package app

import (
	"context"
	"errors"
	"strconv"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/masterdata/store"
	"github.com/erwana32/apotekerza/internal/masterdata/store/gen"
	"github.com/erwana32/apotekerza/internal/platform/db"
	"github.com/erwana32/apotekerza/internal/platform/ids"
)

// UpdateGeneralSettings saves all the general settings of the company and audits
// what changed, in one transaction. The audit entity id is the company.
func (s *Service) UpdateGeneralSettings(ctx context.Context, actor Actor, in GeneralSettings) (GeneralSettings, error) {
	// The errors carry the API's field names, not the setting names of the table.
	for field, months := range map[string]int{
		"receiptMinExpiryMonths": in.ReceiptMinExpiryMonths,
		"saleMinExpiryMonths":    in.SaleMinExpiryMonths,
	} {
		if months < 0 || months > domain.MaxExpiryMonths {
			return GeneralSettings{}, domain.ErrValidation(field, "must be from 0 to "+strconv.Itoa(domain.MaxExpiryMonths))
		}
	}
	type settingValue struct {
		definition domain.SettingDefinition
		value      string
	}
	values := []settingValue{
		{domain.SettingBlockReceiptNearExpiry, strconv.FormatBool(in.BlockReceiptNearExpiry)},
		{domain.SettingReceiptMinExpiryMonths, strconv.Itoa(in.ReceiptMinExpiryMonths)},
		{domain.SettingBlockSaleNearExpiry, strconv.FormatBool(in.BlockSaleNearExpiry)},
		{domain.SettingSaleMinExpiryMonths, strconv.Itoa(in.SaleMinExpiryMonths)},
	}

	err := db.WithTx(ctx, s.pool, func(ctx context.Context, tx pgx.Tx) error {
		queries := store.New(tx)
		before, err := readGeneralSettings(ctx, queries, actor.CompanyID)
		if err != nil {
			return err
		}
		ruleName := func(id *uuid.UUID) (string, bool, error) {
			if id == nil {
				return "", false, nil
			}
			rule, err := queries.GetTaxRuleByID(ctx, *id)
			if errors.Is(err, store.ErrTaxRuleNotFound) {
				return "", false, nil
			}
			return rule.Name, rule.IsActive, err
		}
		previousRule, _, err := ruleName(before.DefaultTaxRuleID)
		if err != nil {
			return err
		}
		nextRule, active, err := ruleName(in.DefaultTaxRuleID)
		if err != nil {
			return err
		}
		if in.DefaultTaxRuleID == nil {
			definition := domain.SettingDefaultTaxRuleID
			if err := queries.DeleteSetting(ctx, gen.DeleteSettingParams{
				CompanyID: actor.CompanyID, SettingGroup: definition.Group,
				SettingName: definition.Name, Platform: string(domain.PlatformAll),
			}); err != nil {
				return err
			}
		} else {
			if !active {
				return domain.ErrValidation("defaultTaxRuleId", "is not an active tax rule")
			}
			values = append(values, settingValue{domain.SettingDefaultTaxRuleID, in.DefaultTaxRuleID.String()})
		}
		for _, setting := range values {
			id, err := ids.New()
			if err != nil {
				return err
			}
			if _, err := queries.UpsertSetting(ctx, gen.UpsertSettingParams{
				ID: id, CompanyID: actor.CompanyID,
				SettingGroup: setting.definition.Group, SettingName: setting.definition.Name,
				SettingValue: setting.value, SettingValueType: string(setting.definition.Type),
				Platform: string(domain.PlatformAll), ActorID: actor.userID(),
			}); err != nil {
				return err
			}
		}
		changes := map[string]any{}
		change(changes, "blockReceiptNearExpiry", before.BlockReceiptNearExpiry, in.BlockReceiptNearExpiry)
		change(changes, "receiptMinExpiryMonths", before.ReceiptMinExpiryMonths, in.ReceiptMinExpiryMonths)
		change(changes, "blockSaleNearExpiry", before.BlockSaleNearExpiry, in.BlockSaleNearExpiry)
		change(changes, "saleMinExpiryMonths", before.SaleMinExpiryMonths, in.SaleMinExpiryMonths)
		change(changes, "defaultTaxRule", previousRule, nextRule)
		if len(changes) == 0 {
			return nil
		}
		return s.recordAudit(ctx, tx, AuditEvent{
			CompanyID:   actor.CompanyID,
			ActorUserID: actor.userID(),
			Action:      domain.ActionUpdate,
			Entity:      domain.EntityGeneralSettings,
			EntityID:    &actor.CompanyID,
			Changes:     changes,
		})
	})
	if err != nil {
		return GeneralSettings{}, asDomainError(err)
	}
	return in, nil
}
