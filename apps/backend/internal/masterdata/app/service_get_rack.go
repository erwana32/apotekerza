package app

import (
	"context"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/masterdata/store"
	"github.com/erwana32/apotekerza/internal/masterdata/store/gen"
)

// GetRack returns one rack of the company's master.
func (s *Service) GetRack(ctx context.Context, companyID, rackID uuid.UUID) (domain.Rack, error) {
	rack, err := store.New(s.pool).GetRackByID(ctx, rackID, companyID)
	if err != nil {
		return domain.Rack{}, asDomainError(rackStoreError(err))
	}
	return rack, nil
}

// RackPage is one page of racks plus the cursor for the next page.
type RackPage struct {
	Items      []domain.Rack
	NextCursor *string
}

// ListRacks returns one page of the company's racks ordered by name,
// case-insensitively, keyset-paginated on (lower(name), id).
func (s *Service) ListRacks(ctx context.Context, companyID uuid.UUID, in ListMastersInput) (RackPage, error) {
	afterName, afterID, search, pageSize, err := masterListQuery(in)
	if err != nil {
		return RackPage{}, err
	}
	rows, err := store.New(s.pool).ListRacks(ctx, gen.ListRacksParams{
		CompanyID: companyID,
		Search:    search,
		IsActive:  in.IsActive,
		AfterName: afterName,
		AfterID:   afterID,
		PageSize:  pageSize,
	})
	if err != nil {
		return RackPage{}, asDomainError(err)
	}
	page := RackPage{}
	if len(rows) > in.Limit {
		rows = rows[:in.Limit]
		cursor, err := encodeMasterCursor(rows[len(rows)-1].Name, rows[len(rows)-1].ID)
		if err != nil {
			return RackPage{}, asDomainError(err)
		}
		page.NextCursor = &cursor
	}
	page.Items = rows
	return page, nil
}
