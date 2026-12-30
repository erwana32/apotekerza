package app

import (
	"context"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/masterdata/store"
	"github.com/erwana32/apotekerza/internal/masterdata/store/gen"
)

// GetWarehouse returns one warehouse of the company's master.
func (s *Service) GetWarehouse(ctx context.Context, companyID, warehouseID uuid.UUID) (domain.Warehouse, error) {
	warehouse, err := store.New(s.pool).GetWarehouseByID(ctx, warehouseID, companyID)
	if err != nil {
		return domain.Warehouse{}, asDomainError(warehouseStoreError(err))
	}
	return warehouse, nil
}

// WarehousePage is one page of warehouses plus the cursor for the next page.
type WarehousePage struct {
	Items      []domain.Warehouse
	NextCursor *string
}

// ListWarehouses returns one page of the company's warehouses ordered by name,
// case-insensitively, keyset-paginated on (lower(name), id).
func (s *Service) ListWarehouses(ctx context.Context, companyID uuid.UUID, in ListMastersInput) (WarehousePage, error) {
	afterName, afterID, search, pageSize, err := masterListQuery(in)
	if err != nil {
		return WarehousePage{}, err
	}
	rows, err := store.New(s.pool).ListWarehouses(ctx, gen.ListWarehousesParams{
		CompanyID: companyID,
		Search:    search,
		IsActive:  in.IsActive,
		AfterName: afterName,
		AfterID:   afterID,
		PageSize:  pageSize,
	})
	if err != nil {
		return WarehousePage{}, asDomainError(err)
	}
	page := WarehousePage{}
	if len(rows) > in.Limit {
		rows = rows[:in.Limit]
		cursor, err := encodeMasterCursor(rows[len(rows)-1].Name, rows[len(rows)-1].ID)
		if err != nil {
			return WarehousePage{}, asDomainError(err)
		}
		page.NextCursor = &cursor
	}
	page.Items = rows
	return page, nil
}
