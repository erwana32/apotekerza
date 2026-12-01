//go:build integration

package store_test

import (
	"context"
	"errors"
	"testing"

	"github.com/erwana32/apotekerza/internal/masterdata/store"
	"github.com/erwana32/apotekerza/internal/masterdata/store/gen"
)

// contactParams returns a valid supplier insert.
func contactParams(t *testing.T, name string) gen.InsertContactParams {
	t.Helper()
	return gen.InsertContactParams{
		ID: newID(t), IsSupplier: true, IsCustomer: false, IsPbf: false,
		Name: name, IsActive: true,
	}
}

func TestContact_InsertGetUpdateAndList(t *testing.T) {
	ctx := context.Background()
	queries := store.New(newMigratedPool(t))

	pbf := contactParams(t, "PBF Contoh Sejahtera")
	pbf.IsPbf = true
	pbf.Address = ptr("Jl. Contoh 1")
	pbf.Phone = ptr("021000000")
	pbf.Email = ptr("pbf@contoh.test")
	pbf.Notes = ptr("Catatan uji")
	created, err := queries.InsertContact(ctx, pbf)
	if err != nil {
		t.Fatalf("insert contact: %v", err)
	}
	if !created.IsSupplier || !created.IsPBF || created.IsCustomer {
		t.Fatalf("created contact = %+v", created)
	}

	stored, err := queries.GetContactByID(ctx, created.ID)
	if err != nil {
		t.Fatalf("get contact: %v", err)
	}
	if stored.Name != "PBF Contoh Sejahtera" || stored.Address == nil || *stored.Address != "Jl. Contoh 1" {
		t.Fatalf("stored contact = %+v", stored)
	}

	// A contact may be both a supplier and a customer; deactivation keeps it.
	customer := contactParams(t, "Pelanggan Contoh")
	customer.IsSupplier = false
	customer.IsCustomer = true
	customerContact, err := queries.InsertContact(ctx, customer)
	if err != nil {
		t.Fatalf("insert customer: %v", err)
	}
	updated, err := queries.UpdateContact(ctx, gen.UpdateContactParams{
		ID: customerContact.ID, IsSupplier: false, IsCustomer: true, IsPbf: false,
		Name: customerContact.Name, Address: nil, Phone: nil, Email: nil, Notes: nil,
		IsActive: false,
	})
	if err != nil {
		t.Fatalf("update contact: %v", err)
	}
	if updated.IsActive {
		t.Fatal("contact must be inactive after update")
	}

	// Search matches the name, and the role filter narrows the list.
	searched, err := queries.ListContacts(ctx, gen.ListContactsParams{
		Search: ptr("pbf"), PageSize: 10,
	})
	if err != nil {
		t.Fatalf("search contacts: %v", err)
	}
	if len(searched) != 1 || searched[0].ID != created.ID {
		t.Fatalf("search result = %+v", searched)
	}

	customers, err := queries.ListContacts(ctx, gen.ListContactsParams{
		IsCustomer: ptr(true), PageSize: 10,
	})
	if err != nil {
		t.Fatalf("filter customers: %v", err)
	}
	if len(customers) != 1 || customers[0].ID != customerContact.ID {
		t.Fatalf("customer result = %+v", customers)
	}

	if _, err := queries.GetContactByID(ctx, newID(t)); !errors.Is(err, store.ErrContactNotFound) {
		t.Fatalf("unknown contact error = %v, want ErrContactNotFound", err)
	}
}

func TestContact_KeysetPaginationByLowerName(t *testing.T) {
	ctx := context.Background()
	queries := store.New(newMigratedPool(t))

	for _, name := range []string{"beta", "Alpha", "gamma"} {
		if _, err := queries.InsertContact(ctx, contactParams(t, name)); err != nil {
			t.Fatalf("insert %s: %v", name, err)
		}
	}

	// Ordered by lower(name), so "Alpha" comes before "beta".
	first, err := queries.ListContacts(ctx, gen.ListContactsParams{PageSize: 2})
	if err != nil {
		t.Fatalf("first page: %v", err)
	}
	if len(first) != 2 || first[0].Name != "Alpha" || first[1].Name != "beta" {
		t.Fatalf("first page = %+v", first)
	}

	last := first[1]
	second, err := queries.ListContacts(ctx, gen.ListContactsParams{
		AfterName: ptr(last.Name), AfterID: &last.ID, PageSize: 2,
	})
	if err != nil {
		t.Fatalf("second page: %v", err)
	}
	if len(second) != 1 || second[0].Name != "gamma" {
		t.Fatalf("second page = %+v", second)
	}
}
