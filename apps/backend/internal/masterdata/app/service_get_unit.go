package app

import (
	"context"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/masterdata/store"
	"github.com/erwana32/apotekerza/internal/masterdata/store/gen"
)

// GetUnit returns one entry of the company's master.
func (s *Service) GetUnit(ctx context.Context, companyID, entryID uuid.UUID) (domain.Unit, error) {
	entry, err := store.New(s.pool).GetUnitByID(ctx, entryID, companyID)
	if err != nil {
		return domain.Unit{}, asDomainError(unitMasterStoreError(err))
	}
	return entry, nil
}

// UnitPage is one page of entries plus the cursor for the next page.
type UnitPage struct {
	Items      []domain.Unit
	NextCursor *string
}

// ListUnits returns one page of the company's master ordered by name,
// case-insensitively, keyset-paginated on (lower(name), id).
func (s *Service) ListUnits(ctx context.Context, companyID uuid.UUID, in ListMastersInput) (UnitPage, error) {
	afterName, afterID, search, pageSize, err := masterListQuery(in)
	if err != nil {
		return UnitPage{}, err
	}

	rows, err := store.New(s.pool).ListUnits(ctx, gen.ListUnitsParams{
		CompanyID: companyID,
		Search:    search,
		IsActive:  in.IsActive,
		AfterName: afterName,
		AfterID:   afterID,
		PageSize:  pageSize,
	})
	if err != nil {
		return UnitPage{}, asDomainError(err)
	}

	page := UnitPage{}
	if len(rows) > in.Limit {
		rows = rows[:in.Limit]
		last := rows[len(rows)-1]
		cursor, err := encodeMasterCursor(last.Name, last.ID)
		if err != nil {
			return UnitPage{}, asDomainError(err)
		}
		page.NextCursor = &cursor
	}
	page.Items = rows
	return page, nil
}
