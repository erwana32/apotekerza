package app

import (
	"context"
	"errors"
	"strings"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/masterdata/store"
)

// GetCompany returns one company (the pharmacy).
func (s *Service) GetCompany(ctx context.Context, companyID uuid.UUID) (domain.Company, error) {
	company, err := store.New(s.pool).GetCompanyByID(ctx, companyID)
	if err != nil {
		return domain.Company{}, asDomainError(companyStoreError(err))
	}
	return company, nil
}

// CompanyInput is the editable part of a company. parentId is not here: branch
// creation is deferred, so a company never changes its place in the tree.
type CompanyInput struct {
	Name                 string
	LicenceNumber        *string
	PharmacistInCharge   *string
	PharmacistSIPANumber *string
	PharmacistSTRANumber *string
	Address              *string
	Phone                *string
	Email                *string
	IsActive             bool
}

// normalized trims the name and turns an empty optional value into NULL, so an
// old placeholder row can be completed field by field.
func (in CompanyInput) normalized() CompanyInput {
	in.Name = strings.TrimSpace(in.Name)
	in.LicenceNumber = optionalText(in.LicenceNumber)
	in.PharmacistInCharge = optionalText(in.PharmacistInCharge)
	in.PharmacistSIPANumber = optionalText(in.PharmacistSIPANumber)
	in.PharmacistSTRANumber = optionalText(in.PharmacistSTRANumber)
	in.Address = optionalText(in.Address)
	in.Phone = optionalText(in.Phone)
	in.Email = optionalText(in.Email)
	return in
}

// toDomain converts the input to the domain type; the caller validates it once
// the stored parent is known.
func (in CompanyInput) toDomain(companyID uuid.UUID) domain.Company {
	return domain.Company{
		ID:                   companyID,
		Name:                 in.Name,
		LicenceNumber:        in.LicenceNumber,
		PharmacistInCharge:   in.PharmacistInCharge,
		PharmacistSIPANumber: in.PharmacistSIPANumber,
		PharmacistSTRANumber: in.PharmacistSTRANumber,
		Address:              in.Address,
		Phone:                in.Phone,
		Email:                in.Email,
		IsActive:             in.IsActive,
	}
}

// companyStoreError maps a store sentinel to the module's domain error.
func companyStoreError(err error) error {
	switch {
	case errors.Is(err, store.ErrCompanyNotFound):
		return domain.ErrCompanyNotFound
	case errors.Is(err, store.ErrLicenceNumberTaken):
		return domain.ErrLicenceNumberTaken
	}
	return err
}

// companyAuditChanges describes what changed between two companies. It records
// the APJ identity fields because changing them affects documents confirmed
// later; documents already confirmed keep their snapshot.
func companyAuditChanges(before, after domain.Company) map[string]any {
	changes := map[string]any{}
	change(changes, "name", before.Name, after.Name)
	diffOptional(changes, "licenceNumber", before.LicenceNumber, after.LicenceNumber)
	diffOptional(changes, "pharmacistInCharge", before.PharmacistInCharge, after.PharmacistInCharge)
	diffOptional(changes, "pharmacistSipaNumber", before.PharmacistSIPANumber, after.PharmacistSIPANumber)
	diffOptional(changes, "pharmacistStraNumber", before.PharmacistSTRANumber, after.PharmacistSTRANumber)
	diffOptional(changes, "address", before.Address, after.Address)
	diffOptional(changes, "phone", before.Phone, after.Phone)
	diffOptional(changes, "email", before.Email, after.Email)
	change(changes, "isActive", before.IsActive, after.IsActive)
	return changes
}
