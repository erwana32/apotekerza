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
	// ErrRackNotFound is returned when no rack of the company matches the lookup.
	ErrRackNotFound = errors.New("masterdata: rack not found")
	// ErrRackNameTaken is returned when another rack of the company already uses
	// the name (case-insensitively).
	ErrRackNameTaken = errors.New("masterdata: rack name already exists")
)

// rackNameKey is the unique index behind the name rule. Go matches it to turn
// the database error into ErrRackNameTaken, so an integration test covers it.
const rackNameKey = "ms_racks_company_id_lower_name_key"

// GetRackByID fetches one rack of the company.
func (q *Queries) GetRackByID(ctx context.Context, id, companyID uuid.UUID) (domain.Rack, error) {
	row, err := q.Queries.GetRackByID(ctx, gen.GetRackByIDParams{ID: id, CompanyID: companyID})
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Rack{}, fmt.Errorf("store: rack %s: %w", id, ErrRackNotFound)
	}
	if err != nil {
		return domain.Rack{}, fmt.Errorf("store: get rack by id: %w", err)
	}
	return rackFromMasterRow(row.MsRack, row.CreatedByName, row.UpdatedByName), nil
}

// ListRacks returns one page ordered by name.
func (q *Queries) ListRacks(ctx context.Context, params gen.ListRacksParams) ([]domain.Rack, error) {
	rows, err := q.Queries.ListRacks(ctx, params)
	if err != nil {
		return nil, fmt.Errorf("store: list racks: %w", err)
	}
	items := make([]domain.Rack, 0, len(rows))
	for _, row := range rows {
		items = append(items, rackFromMasterRow(row.MsRack, row.CreatedByName, row.UpdatedByName))
	}
	return items, nil
}

// InsertRack creates a rack and maps a duplicate name to ErrRackNameTaken.
func (q *Queries) InsertRack(ctx context.Context, params gen.InsertRackParams) (domain.Rack, error) {
	row, err := q.Queries.InsertRack(ctx, params)
	if isUniqueViolation(err, rackNameKey) {
		return domain.Rack{}, fmt.Errorf("store: %w", ErrRackNameTaken)
	}
	if err != nil {
		return domain.Rack{}, fmt.Errorf("store: insert rack: %w", err)
	}
	return rackFromMasterRow(row, nil, nil), nil
}

// UpdateRack writes the name and the active flag and returns the stored row.
func (q *Queries) UpdateRack(ctx context.Context, params gen.UpdateRackParams) (domain.Rack, error) {
	row, err := q.Queries.UpdateRack(ctx, params)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Rack{}, fmt.Errorf("store: rack %s: %w", params.ID, ErrRackNotFound)
	}
	if isUniqueViolation(err, rackNameKey) {
		return domain.Rack{}, fmt.Errorf("store: %w", ErrRackNameTaken)
	}
	if err != nil {
		return domain.Rack{}, fmt.Errorf("store: update rack: %w", err)
	}
	return rackFromMasterRow(row, nil, nil), nil
}

// rackFromMasterRow converts a stored rack row to the domain type.
func rackFromMasterRow(row gen.MsRack, createdByName, updatedByName *string) domain.Rack {
	return domain.Rack{MasterRecord: masterRecordFromRow(
		row.ID, row.CompanyID, row.Name, row.IsActive,
		row.CreatedAt, row.CreatedBy, createdByName,
		row.UpdatedAt, row.UpdatedBy, updatedByName,
	)}
}
