package store

import (
	"context"
	"fmt"

	"github.com/erwana32/apotekerza/internal/masterdata/store/gen"
)

// ListSettings returns the saved values of one group of a company.
func (q *Queries) ListSettings(ctx context.Context, params gen.ListSettingsParams) ([]gen.ListSettingsRow, error) {
	rows, err := q.Queries.ListSettings(ctx, params)
	if err != nil {
		return nil, fmt.Errorf("store: list settings: %w", err)
	}
	return rows, nil
}

// UpsertSetting saves one value.
func (q *Queries) UpsertSetting(ctx context.Context, params gen.UpsertSettingParams) (gen.MsSetting, error) {
	row, err := q.Queries.UpsertSetting(ctx, params)
	if err != nil {
		return gen.MsSetting{}, fmt.Errorf("store: upsert setting: %w", err)
	}
	return row, nil
}

// DeleteSetting removes one saved value; deleting a value that is not there is
// not an error.
func (q *Queries) DeleteSetting(ctx context.Context, params gen.DeleteSettingParams) error {
	if _, err := q.Queries.DeleteSetting(ctx, params); err != nil {
		return fmt.Errorf("store: delete setting: %w", err)
	}
	return nil
}
