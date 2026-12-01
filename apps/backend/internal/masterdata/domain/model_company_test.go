package domain_test

import (
	"testing"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
)

func TestValidateCompany(t *testing.T) {
	company := domain.Company{
		ID:                   uuid.New(),
		Name:                 "Apotek Contoh",
		LicenceNumber:        ptr("SIA-0000/CONTOH/2026"),
		PharmacistInCharge:   ptr("apt. Contoh Nama, S.Farm."),
		PharmacistSIPANumber: ptr("SIPA-CONTOH-0001"),
		PharmacistSTRANumber: ptr("STRA-CONTOH-0001"),
		IsActive:             true,
	}
	if err := domain.ValidateCompany(company); err != nil {
		t.Fatalf("valid company: %v", err)
	}

	// The APJ details may be empty on a placeholder row created from old data.
	placeholder := company
	placeholder.LicenceNumber = nil
	placeholder.PharmacistInCharge = nil
	placeholder.PharmacistSIPANumber = nil
	placeholder.PharmacistSTRANumber = nil
	if err := domain.ValidateCompany(placeholder); err != nil {
		t.Fatalf("placeholder company: %v", err)
	}

	blankName := company
	blankName.Name = " "
	requireField(t, domain.ValidateCompany(blankName), "name")

	selfParent := company
	selfParent.ParentID = &company.ID
	requireField(t, domain.ValidateCompany(selfParent), "parentId")

	blankLicence := company
	blankLicence.LicenceNumber = ptr(" ")
	requireField(t, domain.ValidateCompany(blankLicence), "licenceNumber")

	blankSIPA := company
	blankSIPA.PharmacistSIPANumber = ptr("")
	requireField(t, domain.ValidateCompany(blankSIPA), "pharmacistSipaNumber")
}
