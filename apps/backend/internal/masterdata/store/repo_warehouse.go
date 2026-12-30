package store

import (
	"context"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/masterdata/store/gen"
)

var (
	// ErrWarehouseNotFound is returned when no warehouse of the company matches
	// the lookup.
	ErrWarehouseNotFound = errors.New("masterdata: warehouse not found")
	// ErrWarehouseNameTaken is returned when another warehouse of the company
	// already uses the name (case-insensitively).
	ErrWarehouseNameTaken = errors.New("masterdata: warehouse name already exists")
	// ErrDefaultWarehouseRequired is returned when a write would deactivate the
	// company's default warehouse.
	ErrDefaultWarehouseRequired = errors.New("masterdata: default warehouse must stay active")
)

const (
	warehouseNameKey       = "ms_warehouses_company_id_lower_name_key"
	warehouseDefaultActive = "ms_warehouses_default_active"
)

// GetWarehouseByID fetches one warehouse of the company.
func (q *Queries) GetWarehouseByID(ctx context.Context, id, companyID uuid.UUID) (domain.Warehouse, error) {
	row, err := q.Queries.GetWarehouseByID(ctx, gen.GetWarehouseByIDParams{ID: id, CompanyID: companyID})
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Warehouse{}, fmt.Errorf("store: warehouse %s: %w", id, ErrWarehouseNotFound)
	}
	if err != nil {
		return domain.Warehouse{}, fmt.Errorf("store: get warehouse by id: %w", err)
	}
	return warehouseFromMasterRow(row.MsWarehouse, row.CreatedByName, row.UpdatedByName), nil
}

// ListWarehouses returns one page ordered by name.
func (q *Queries) ListWarehouses(ctx context.Context, params gen.ListWarehousesParams) ([]domain.Warehouse, error) {
	rows, err := q.Queries.ListWarehouses(ctx, params)
	if err != nil {
		return nil, fmt.Errorf("store: list warehouses: %w", err)
	}
	items := make([]domain.Warehouse, 0, len(rows))
	for _, row := range rows {
		items = append(items, warehouseFromMasterRow(row.MsWarehouse, row.CreatedByName, row.UpdatedByName))
	}
	return items, nil
}

// InsertWarehouse creates a warehouse. The API path never sets is_default; the
// seed creates the first default per company.
func (q *Queries) InsertWarehouse(ctx context.Context, params gen.InsertWarehouseParams) (domain.Warehouse, error) {
	row, err := q.Queries.InsertWarehouse(ctx, params)
	if isUniqueViolation(err, warehouseNameKey) {
		return domain.Warehouse{}, fmt.Errorf("store: %w", ErrWarehouseNameTaken)
	}
	if isCheckViolation(err, warehouseDefaultActive) {
		return domain.Warehouse{}, fmt.Errorf("store: %w", ErrDefaultWarehouseRequired)
	}
	if err != nil {
		return domain.Warehouse{}, fmt.Errorf("store: insert warehouse: %w", err)
	}
	return warehouseFromMasterRow(row, nil, nil), nil
}

// UpdateWarehouse writes the name, head, and active flag and returns the stored
// row. is_default is never written here; changing it is an app-code operation.
func (q *Queries) UpdateWarehouse(ctx context.Context, params gen.UpdateWarehouseParams) (domain.Warehouse, error) {
	row, err := q.Queries.UpdateWarehouse(ctx, params)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Warehouse{}, fmt.Errorf("store: warehouse %s: %w", params.ID, ErrWarehouseNotFound)
	}
	if isUniqueViolation(err, warehouseNameKey) {
		return domain.Warehouse{}, fmt.Errorf("store: %w", ErrWarehouseNameTaken)
	}
	if isCheckViolation(err, warehouseDefaultActive) {
		return domain.Warehouse{}, fmt.Errorf("store: %w", ErrDefaultWarehouseRequired)
	}
	if err != nil {
		return domain.Warehouse{}, fmt.Errorf("store: update warehouse: %w", err)
	}
	return warehouseFromMasterRow(row, nil, nil), nil
}

// isCheckViolation reports whether err violates the named CHECK constraint.
func isCheckViolation(err error, constraint string) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23514" && pgErr.ConstraintName == constraint
}

// warehouseFromMasterRow converts a stored warehouse row to the domain type.
func warehouseFromMasterRow(row gen.MsWarehouse, createdByName, updatedByName *string) domain.Warehouse {
	return domain.Warehouse{
		MasterRecord: masterRecordFromRow(
			row.ID, row.CompanyID, row.Name, row.IsActive,
			row.CreatedAt, row.CreatedBy, createdByName,
			row.UpdatedAt, row.UpdatedBy, updatedByName,
		),
		HeadName:  row.HeadName,
		IsDefault: row.IsDefault,
	}
}
