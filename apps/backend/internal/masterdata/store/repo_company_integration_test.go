//go:build integration

package store_test

import (
	"context"
	"errors"
	"testing"

	"github.com/erwana32/apotekerza/internal/masterdata/store"
	"github.com/erwana32/apotekerza/internal/masterdata/store/gen"
	"github.com/erwana32/apotekerza/internal/platform/ids"
)

func TestCompany_ReadsTheSeededDefaultAndUpdatesAPJ(t *testing.T) {
	ctx := context.Background()
	queries := store.New(newMigratedPool(t))

	company, err := queries.GetCompanyByID(ctx, ids.DefaultCompanyID)
	if err != nil {
		t.Fatalf("get seeded company: %v", err)
	}
	if company.ParentID != nil {
		t.Fatalf("parent_id = %s, want NULL for the first pharmacy", company.ParentID)
	}
	if company.PharmacistSIPANumber == nil || *company.PharmacistSIPANumber != "SIPA-CONTOH-0001" {
		t.Fatalf("seeded SIPA = %v", company.PharmacistSIPANumber)
	}
	if company.PharmacistSTRANumber == nil || *company.PharmacistSTRANumber != "STRA-CONTOH-0001" {
		t.Fatalf("seeded STRA = %v", company.PharmacistSTRANumber)
	}

	// The company screen replaces the placeholders with the real APJ details.
	updated, err := queries.UpdateCompany(ctx, gen.UpdateCompanyParams{
		ID:                   company.ID,
		Name:                 "Apotek Uji",
		LicenceNumber:        ptr("SIA-9999/UJI/2026"),
		PharmacistInCharge:   ptr("apt. Nama Uji, S.Farm."),
		PharmacistSipaNumber: ptr("SIPA-UJI-0001"),
		PharmacistStraNumber: ptr("STRA-UJI-0001"),
		Address:              ptr("Jl. Uji 1"),
		Phone:                ptr("021111111"),
		Email:                ptr("apotek@contoh.test"),
		IsActive:             true,
	})
	if err != nil {
		t.Fatalf("update company: %v", err)
	}
	if updated.Name != "Apotek Uji" || updated.PharmacistSIPANumber == nil ||
		*updated.PharmacistSIPANumber != "SIPA-UJI-0001" {
		t.Fatalf("updated company = %+v", updated)
	}
	if updated.ID != ids.DefaultCompanyID {
		t.Fatalf("company id changed to %s", updated.ID)
	}

	if _, err := queries.GetCompanyByID(ctx, newID(t)); !errors.Is(err, store.ErrCompanyNotFound) {
		t.Fatalf("unknown company error = %v, want ErrCompanyNotFound", err)
	}
}

func TestCompany_LicenceNumberIsUnique(t *testing.T) {
	ctx := context.Background()
	pool := newMigratedPool(t)
	queries := store.New(pool)

	// A second row (a branch-style child) claims a licence number.
	otherID := newID(t)
	if _, err := pool.Exec(ctx,
		`INSERT INTO masterdata_companies (id, parent_id, name, licence_number)
		 VALUES ($1, $2, 'Apotek Uji Cabang', 'SIA-UJI-0002')`,
		otherID, ids.DefaultCompanyID,
	); err != nil {
		t.Fatalf("insert second company: %v", err)
	}

	company, err := queries.GetCompanyByID(ctx, ids.DefaultCompanyID)
	if err != nil {
		t.Fatalf("get default company: %v", err)
	}
	_, err = queries.UpdateCompany(ctx, gen.UpdateCompanyParams{
		ID: company.ID, Name: company.Name,
		LicenceNumber:      ptr("SIA-UJI-0002"),
		PharmacistInCharge: company.PharmacistInCharge,
		IsActive:           true,
	})
	if !errors.Is(err, store.ErrLicenceNumberTaken) {
		t.Fatalf("duplicate licence error = %v, want ErrLicenceNumberTaken", err)
	}

	// Reading an unknown id is ErrCompanyNotFound, and the parent of a branch is
	// the default company.
	branch, err := queries.GetCompanyByID(ctx, otherID)
	if err != nil {
		t.Fatalf("get branch: %v", err)
	}
	if branch.ParentID == nil || *branch.ParentID != ids.DefaultCompanyID {
		t.Fatalf("branch parent = %v, want the default company", branch.ParentID)
	}
}
