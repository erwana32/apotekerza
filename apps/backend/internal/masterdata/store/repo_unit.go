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
	// ErrMasterUnitNotFound is returned when no unit of the company matches the lookup.
	ErrMasterUnitNotFound = errors.New("masterdata: unit not found")
	// ErrMasterUnitNameTaken is returned when another unit of the company already uses
	// the name (case-insensitively).
	ErrMasterUnitNameTaken = errors.New("masterdata: unit name already exists")
)

// unitNameKey is the unique index behind the name rule. Go matches it to turn the
// database error into ErrMasterUnitNameTaken, so an integration test covers it.
const unitNameKey = "ms_units_company_id_lower_name_key"

// GetUnitByID fetches one unit of the company.
func (q *Queries) GetUnitByID(ctx context.Context, id, companyID uuid.UUID) (domain.Unit, error) {
	row, err := q.Queries.GetUnitByID(ctx, gen.GetUnitByIDParams{ID: id, CompanyID: companyID})
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Unit{}, fmt.Errorf("store: unit %s: %w", id, ErrMasterUnitNotFound)
	}
	if err != nil {
		return domain.Unit{}, fmt.Errorf("store: get unit by id: %w", err)
	}
	return unitFromMasterRow(row.MsUnit, row.CreatedByName, row.UpdatedByName), nil
}

// ListUnits returns one page ordered by name. The caller passes PageSize one
// larger than the page it shows, and AfterName and AfterID of the last row of
// the previous page for the next one.
func (q *Queries) ListUnits(ctx context.Context, params gen.ListUnitsParams) ([]domain.Unit, error) {
	rows, err := q.Queries.ListUnits(ctx, params)
	if err != nil {
		return nil, fmt.Errorf("store: list units: %w", err)
	}
	items := make([]domain.Unit, 0, len(rows))
	for _, row := range rows {
		items = append(items, unitFromMasterRow(row.MsUnit, row.CreatedByName, row.UpdatedByName))
	}
	return items, nil
}

// InsertUnit creates an unit and maps a duplicate name to ErrMasterUnitNameTaken.
func (q *Queries) InsertUnit(ctx context.Context, params gen.InsertUnitParams) (domain.Unit, error) {
	row, err := q.Queries.InsertUnit(ctx, params)
	if isUniqueViolation(err, unitNameKey) {
		return domain.Unit{}, fmt.Errorf("store: %w", ErrMasterUnitNameTaken)
	}
	if err != nil {
		return domain.Unit{}, fmt.Errorf("store: insert unit: %w", err)
	}
	return unitFromMasterRow(row, nil, nil), nil
}

// UpdateUnit writes the name and the active flag and returns the stored row.
func (q *Queries) UpdateUnit(ctx context.Context, params gen.UpdateUnitParams) (domain.Unit, error) {
	row, err := q.Queries.UpdateUnit(ctx, params)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Unit{}, fmt.Errorf("store: unit %s: %w", params.ID, ErrMasterUnitNotFound)
	}
	if isUniqueViolation(err, unitNameKey) {
		return domain.Unit{}, fmt.Errorf("store: %w", ErrMasterUnitNameTaken)
	}
	if err != nil {
		return domain.Unit{}, fmt.Errorf("store: update unit: %w", err)
	}
	return unitFromMasterRow(row, nil, nil), nil
}

// GetUnitIDByLowerName resolves a unit name (case-insensitively) to its id in the
// company, for GetUnitConversion, which other modules call with a name.
func (q *Queries) GetUnitIDByLowerName(ctx context.Context, companyID uuid.UUID, name string) (uuid.UUID, error) {
	id, err := q.Queries.GetUnitIDByLowerName(ctx, gen.GetUnitIDByLowerNameParams{CompanyID: companyID, Lower: name})
	if errors.Is(err, pgx.ErrNoRows) {
		return uuid.Nil, fmt.Errorf("store: unit %q: %w", name, ErrMasterUnitNotFound)
	}
	if err != nil {
		return uuid.Nil, fmt.Errorf("store: get unit id by name: %w", err)
	}
	return id, nil
}

// unitFromMasterRow converts a stored unit row to the domain type.
func unitFromMasterRow(row gen.MsUnit, createdByName, updatedByName *string) domain.Unit {
	return domain.Unit{MasterRecord: masterRecordFromRow(
		row.ID, row.CompanyID, row.Name, row.IsActive,
		row.CreatedAt, row.CreatedBy, createdByName,
		row.UpdatedAt, row.UpdatedBy, updatedByName,
	)}
}
