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
	// ErrCompanyNotFound is returned when no company matches the lookup.
	ErrCompanyNotFound = errors.New("masterdata: company not found")
	// ErrLicenceNumberTaken is returned when another company already uses that
	// SIA number.
	ErrLicenceNumberTaken = errors.New("masterdata: licence number already used by another company")
)

// GetCompanyByID fetches a company. A missing row is ErrCompanyNotFound.
func (q *Queries) GetCompanyByID(ctx context.Context, id uuid.UUID) (domain.Company, error) {
	row, err := q.Queries.GetCompanyByID(ctx, id)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Company{}, fmt.Errorf("store: company %s: %w", id, ErrCompanyNotFound)
	}
	if err != nil {
		return domain.Company{}, fmt.Errorf("store: get company by id: %w", err)
	}
	return companyFromRow(row.MasterdataCompany, row.CreatedByName, row.UpdatedByName), nil
}

// UpdateCompany writes the editable company columns and returns the stored row.
// parent_id is not editable here: branch management is deferred.
func (q *Queries) UpdateCompany(ctx context.Context, params gen.UpdateCompanyParams) (domain.Company, error) {
	row, err := q.Queries.UpdateCompany(ctx, params)
	if errors.Is(err, pgx.ErrNoRows) {
		return domain.Company{}, fmt.Errorf("store: company %s: %w", params.ID, ErrCompanyNotFound)
	}
	if isUniqueViolation(err, "masterdata_companies_licence_number_key") {
		return domain.Company{}, fmt.Errorf("store: %w", ErrLicenceNumberTaken)
	}
	if err != nil {
		return domain.Company{}, fmt.Errorf("store: update company: %w", err)
	}
	return companyFromRow(row, nil, nil), nil
}

// companyFromRow converts a stored row to the domain type.
func companyFromRow(row gen.MasterdataCompany, createdByName, updatedByName *string) domain.Company {
	return domain.Company{
		ID:                   row.ID,
		ParentID:             row.ParentID,
		Name:                 row.Name,
		LicenceNumber:        row.LicenceNumber,
		PharmacistInCharge:   row.PharmacistInCharge,
		PharmacistSIPANumber: row.PharmacistSipaNumber,
		PharmacistSTRANumber: row.PharmacistStraNumber,
		Address:              row.Address,
		Phone:                row.Phone,
		Email:                row.Email,
		IsActive:             row.IsActive,
		CreatedAt:            row.CreatedAt,
		CreatedBy:            userRefFromRow(row.CreatedBy, createdByName),
		UpdatedAt:            row.UpdatedAt,
		UpdatedBy:            userRefFromRow(row.UpdatedBy, updatedByName),
	}
}
