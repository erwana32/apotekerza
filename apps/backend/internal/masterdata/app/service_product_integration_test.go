//go:build integration

package app_test

import (
	"context"
	"testing"
	"time"

	"github.com/erwana32/apotekerza/internal/masterdata/app"
	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/platform/money"
	"github.com/erwana32/apotekerza/internal/platform/testutil"
)

func TestCreateProduct_NormalizesCodeAndRejectsCaseInsensitiveDuplicate(t *testing.T) {
	ctx := context.Background()
	service, _, actor := newService(t)

	created, err := service.CreateProduct(ctx, actor, productInput(t, " obt-0001 "))
	if err != nil {
		t.Fatalf("create product: %v", err)
	}
	if created.Code != "OBT-0001" {
		t.Fatalf("code = %q, want OBT-0001", created.Code)
	}

	_, err = service.CreateProduct(ctx, actor, productInput(t, "obt-0001"))
	wantCode(t, err, "PRODUCT_CODE_TAKEN")
}

func TestCreateProduct_RejectsDuplicateBarcodeAndAllowsControlledClassWithoutPrescription(t *testing.T) {
	ctx := context.Background()
	service, _, actor := newService(t)

	first := productInput(t, "OBT-0001")
	first.Barcode = strPtr("8990000000001")
	if _, err := service.CreateProduct(ctx, actor, first); err != nil {
		t.Fatalf("create first product: %v", err)
	}

	second := productInput(t, "OBT-0002")
	second.Barcode = strPtr("8990000000001")
	_, err := service.CreateProduct(ctx, actor, second)
	wantCode(t, err, "BARCODE_TAKEN")

	narcotic := domain.DrugClassNarcotic
	controlled := productInput(t, "OBT-0003")
	controlled.DrugClass = &narcotic
	controlled.RequiresPrescription = false
	created, err := service.CreateProduct(ctx, actor, controlled)
	if err != nil || created.RequiresPrescription {
		t.Fatalf("a narcotic with the switch off = %+v, %v; want it stored as off", created, err)
	}
}

func TestCreateProduct_RecordsActorsAndAuditInOneTransaction(t *testing.T) {
	ctx := context.Background()
	service, pool, actor := newService(t)

	created, err := service.CreateProduct(ctx, actor, productInput(t, "OBT-0001"))
	if err != nil {
		t.Fatalf("create product: %v", err)
	}
	if created.CreatedBy == nil || created.UpdatedBy == nil {
		t.Fatalf("create returned no actors: %+v", created)
	}
	if created.CreatedBy.ID != actor.UserID || created.CreatedBy.DisplayName != actor.DisplayName {
		t.Fatalf("createdBy = %+v, want %+v", created.CreatedBy, actor)
	}
	if created.UpdatedBy.ID != actor.UserID {
		t.Fatalf("updatedBy = %+v, want actor %s", created.UpdatedBy, actor.UserID)
	}

	var createdBy, updatedBy *string
	err = pool.QueryRow(ctx, `
		SELECT created_by::text, updated_by::text FROM ms_products WHERE id = $1`, created.ID).
		Scan(&createdBy, &updatedBy)
	if err != nil {
		t.Fatalf("read actor columns: %v", err)
	}
	if createdBy == nil || *createdBy != actor.UserID.String() {
		t.Fatalf("created_by = %v, want %s", createdBy, actor.UserID)
	}
	if updatedBy == nil || *updatedBy != actor.UserID.String() {
		t.Fatalf("updated_by = %v, want %s", updatedBy, actor.UserID)
	}

	events := auditEvents(t, pool, domain.EntityProduct, created.ID)
	if len(events) != 1 {
		t.Fatalf("audit events = %d, want 1", len(events))
	}
	if events[0].ActorID == nil || *events[0].ActorID != actor.UserID {
		t.Fatalf("audit actor = %v, want %s", events[0].ActorID, actor.UserID)
	}
	if events[0].Action != domain.ActionCreate {
		t.Fatalf("audit action = %q, want create", events[0].Action)
	}
	if snapshot, ok := events[0].Changes["units"]; !ok {
		t.Fatalf("create audit has no unit snapshot: %v", events[0].Changes)
	} else {
		t.Logf("unit snapshot: %v", snapshot)
	}
}

func TestUpdateProduct_KeepsCreatorAndRecordsTheLastUpdater(t *testing.T) {
	ctx := context.Background()
	service, pool, creator := newService(t)
	updater := newActor(t, pool, "uji.kedua", "Uji Kedua")

	created, err := service.CreateProduct(ctx, creator, productInput(t, "OBT-0001"))
	if err != nil {
		t.Fatalf("create product: %v", err)
	}

	in := productInput(t, "OBT-0001")
	in.Name = "Paracetamol 500 mg (ubah)"
	updated, err := service.UpdateProduct(ctx, updater, created.ID, in)
	if err != nil {
		t.Fatalf("update product: %v", err)
	}
	if updated.CreatedBy == nil || updated.CreatedBy.ID != creator.UserID {
		t.Fatalf("createdBy changed on update: %+v", updated.CreatedBy)
	}
	if updated.UpdatedBy == nil || updated.UpdatedBy.ID != updater.UserID ||
		updated.UpdatedBy.DisplayName != updater.DisplayName {
		t.Fatalf("updatedBy = %+v, want %+v", updated.UpdatedBy, updater)
	}

	stored, err := service.GetProduct(ctx, created.ID)
	if err != nil {
		t.Fatalf("get product: %v", err)
	}
	if stored.Name != in.Name || len(stored.Units) != 2 {
		t.Fatalf("stored product = %+v", stored)
	}
	if stored.UpdatedBy == nil || stored.UpdatedBy.DisplayName != updater.DisplayName {
		t.Fatalf("joined actor name = %+v, want %q", stored.UpdatedBy, updater.DisplayName)
	}

	events := auditEvents(t, pool, domain.EntityProduct, created.ID)
	if len(events) != 2 {
		t.Fatalf("audit events = %d, want 2", len(events))
	}
	if events[0].ActorID == nil || *events[0].ActorID != creator.UserID ||
		events[1].ActorID == nil || *events[1].ActorID != updater.UserID {
		t.Fatalf("audit actors = %v, %v", events[0].ActorID, events[1].ActorID)
	}
	// Both actor columns must agree with the audit rows they belong to.
	var rowCreator, rowUpdater string
	if err := pool.QueryRow(ctx, `
		SELECT created_by::text, updated_by::text FROM ms_products WHERE id = $1`, created.ID).
		Scan(&rowCreator, &rowUpdater); err != nil {
		t.Fatalf("read actor columns: %v", err)
	}
	if rowCreator != events[0].ActorID.String() || rowUpdater != events[1].ActorID.String() {
		t.Fatalf("actor columns %s/%s do not match audit %s/%s",
			rowCreator, rowUpdater, events[0].ActorID, events[1].ActorID)
	}
}

func TestUpdateProduct_DeactivationKeepsProductAndWritesDeactivateAudit(t *testing.T) {
	ctx := context.Background()
	service, pool, actor := newService(t)

	created, err := service.CreateProduct(ctx, actor, productInput(t, "OBT-0001"))
	if err != nil {
		t.Fatalf("create product: %v", err)
	}
	in := productInput(t, "OBT-0001")
	in.IsSold = false
	if _, err := service.UpdateProduct(ctx, actor, created.ID, in); err != nil {
		t.Fatalf("deactivate product: %v", err)
	}

	stored, err := service.GetProduct(ctx, created.ID)
	if err != nil {
		t.Fatalf("a deactivated product must stay readable: %v", err)
	}
	if stored.IsSold {
		t.Fatal("product is still sold")
	}
	if _, err := service.GetUnitConversion(ctx, created.ID, "strip"); err != nil {
		t.Fatalf("deactivated product lost its units: %v", err)
	}

	events := auditEvents(t, pool, domain.EntityProduct, created.ID)
	if len(events) != 2 || events[1].Action != domain.ActionDeactivate {
		t.Fatalf("audit events = %v, want the second one to be deactivate", events)
	}
}

func TestUpdateProduct_EnforcesHETOnUnitPriceAndHETPaths(t *testing.T) {
	ctx := context.Background()
	service, _, actor := newService(t)

	in := productInput(t, "OBT-0001")
	in.HET = moneyPtr(testMoney(t, "1000.00"))
	created, err := service.CreateProduct(ctx, actor, in)
	if err != nil {
		t.Fatalf("create product: %v", err)
	}

	// Path 1: the HET stays, but a unit price now exceeds HET × factor.
	tooExpensive := productInput(t, "OBT-0001")
	tooExpensive.HET = moneyPtr(testMoney(t, "1000.00"))
	tooExpensive.Units[1].SellingPrice = testMoney(t, "10001.00")
	_, err = service.UpdateProduct(ctx, actor, created.ID, tooExpensive)
	wantCode(t, err, "PRICE_EXCEEDS_HET")

	// Path 2: the unit prices stay, but a lower HET makes them exceed it.
	lowerHET := productInput(t, "OBT-0001")
	lowerHET.HET = moneyPtr(testMoney(t, "400.00"))
	_, err = service.UpdateProduct(ctx, actor, created.ID, lowerHET)
	wantCode(t, err, "PRICE_EXCEEDS_HET")

	stored, err := service.GetProduct(ctx, created.ID)
	if err != nil {
		t.Fatalf("get product: %v", err)
	}
	if stored.HET == nil || !stored.HET.Equal(testMoney(t, "1000.00").Decimal) {
		t.Fatalf("a rejected update changed HET to %v", stored.HET)
	}
	if stored.Units[1].SellingPrice.StringFixed(2) != "4500.00" {
		t.Fatalf("a rejected update changed the unit price to %s", stored.Units[1].SellingPrice)
	}
}

func TestUpdateProduct_SmallestUnitIsLockedOnlyAfterStockMovements(t *testing.T) {
	ctx := context.Background()
	service, pool, actor := newService(t)

	created, err := service.CreateProduct(ctx, actor, productInput(t, "OBT-0001"))
	if err != nil {
		t.Fatalf("create product: %v", err)
	}

	renameSmallest := func(name string) app.ProductInput {
		in := productInput(t, "OBT-0001")
		in.Units = []app.ProductUnitInput{
			{ID: created.Units[0].ID, UnitID: seededUnit(t, name), ConversionFactor: 1, SellingPrice: testMoney(t, "500.00")},
			{ID: created.Units[1].ID, UnitID: seededUnit(t, "Strip"), ConversionFactor: 10, SellingPrice: testMoney(t, "4500.00")},
		}
		return in
	}

	// Before any movement, the smallest unit can be renamed.
	if _, err := service.UpdateProduct(ctx, actor, created.ID, renameSmallest("Kapsul")); err != nil {
		t.Fatalf("rename smallest unit without movements: %v", err)
	}

	// One movement in the stock book, written directly: only its existence matters.
	if _, err := pool.Exec(ctx, `
		WITH batch AS (
			INSERT INTO stock_batches (id, company_id, product_id, batch_unit_cost)
			SELECT gen_random_uuid(), company_id, $1, 0 FROM ms_warehouses WHERE is_default
			RETURNING id, company_id, product_id
		)
		INSERT INTO stock_movements (id, company_id, warehouse_id, product_id, batch_id,
			quantity, batch_unit_cost, value_amount, reason, movement_date, source_type, source_id)
		SELECT gen_random_uuid(), batch.company_id, w.id, batch.product_id, batch.id,
			1, 0, 0, 'receipt', '2026-12-31', 'test', batch.id
		FROM batch JOIN ms_warehouses w ON w.company_id = batch.company_id AND w.is_default`,
		created.ID); err != nil {
		t.Fatalf("insert stock movement: %v", err)
	}

	_, err = service.UpdateProduct(ctx, actor, created.ID, renameSmallest("Tablet"))
	wantCode(t, err, "SMALLEST_UNIT_LOCKED")

	stored, err := service.GetProduct(ctx, created.ID)
	if err != nil {
		t.Fatalf("get product: %v", err)
	}
	if stored.Units[0].Name != "Kapsul" {
		t.Fatalf("a rejected rename changed the smallest unit to %q", stored.Units[0].Name)
	}
}

func TestUpdateProduct_RejectsInvalidUnitSetsWithoutTouchingStoredUnits(t *testing.T) {
	ctx := context.Background()
	service, _, actor := newService(t)

	created, err := service.CreateProduct(ctx, actor, productInput(t, "OBT-0001"))
	if err != nil {
		t.Fatalf("create product: %v", err)
	}

	tests := []struct {
		name  string
		units []app.ProductUnitInput
		code  string
	}{
		{
			name: "no smallest unit",
			units: []app.ProductUnitInput{
				{UnitID: seededUnit(t, "Strip"), ConversionFactor: 10, SellingPrice: testMoney(t, "4500.00")},
			},
			code: "SMALLEST_UNIT_REQUIRED",
		},
		{
			name: "two smallest units",
			units: []app.ProductUnitInput{
				{UnitID: seededUnit(t, "Tablet"), ConversionFactor: 1, SellingPrice: testMoney(t, "500.00")},
				{UnitID: seededUnit(t, "Kapsul"), ConversionFactor: 1, SellingPrice: testMoney(t, "500.00")},
			},
			code: "DUPLICATE_SMALLEST_UNIT",
		},
		{
			name: "duplicate name in another case",
			units: []app.ProductUnitInput{
				{UnitID: seededUnit(t, "Tablet"), ConversionFactor: 1, SellingPrice: testMoney(t, "500.00")},
				{UnitID: seededUnit(t, "tablet"), ConversionFactor: 10, SellingPrice: testMoney(t, "4500.00")},
			},
			code: "UNIT_NAME_DUPLICATE",
		},
		{
			name: "equal tier factors",
			units: []app.ProductUnitInput{
				{UnitID: seededUnit(t, "Tablet"), ConversionFactor: 1, SellingPrice: testMoney(t, "500.00")},
				{UnitID: seededUnit(t, "Strip"), ConversionFactor: 5, SellingPrice: testMoney(t, "2500.00")},
				{UnitID: seededUnit(t, "Box"), ConversionFactor: 5, SellingPrice: testMoney(t, "2500.00")},
			},
			code: "UNIT_FACTOR_INVALID",
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			in := productInput(t, "OBT-0001")
			in.Units = tt.units
			_, err := service.UpdateProduct(ctx, actor, created.ID, in)
			wantCode(t, err, tt.code)
		})
	}

	stored, err := service.GetProduct(ctx, created.ID)
	if err != nil {
		t.Fatalf("get product: %v", err)
	}
	if len(stored.Units) != 2 || stored.Units[0].Name != "Tablet" || stored.Units[1].Name != "Strip" {
		t.Fatalf("a rejected update changed stored units: %+v", stored.Units)
	}
}

func TestUpdateProduct_RecordsUnitPriceChangePerUnit(t *testing.T) {
	ctx := context.Background()
	service, pool, actor := newService(t)

	created, err := service.CreateProduct(ctx, actor, productInput(t, "OBT-0001"))
	if err != nil {
		t.Fatalf("create product: %v", err)
	}
	in := productInput(t, "OBT-0001")
	in.Units = []app.ProductUnitInput{
		{ID: created.Units[0].ID, UnitID: seededUnit(t, "Tablet"), ConversionFactor: 1, SellingPrice: testMoney(t, "550.00")},
		{ID: created.Units[1].ID, UnitID: seededUnit(t, "Strip"), ConversionFactor: 10, SellingPrice: testMoney(t, "4500.00")},
	}
	if _, err := service.UpdateProduct(ctx, actor, created.ID, in); err != nil {
		t.Fatalf("update unit price: %v", err)
	}

	events := auditEvents(t, pool, domain.EntityProduct, created.ID)
	changes := events[len(events)-1].Changes
	price, ok := changes["unitPriceAmount.Tablet"].(map[string]any)
	if !ok {
		t.Fatalf("changes = %v, want unitPriceAmount.Tablet", changes)
	}
	if price["from"] != "500.00" || price["to"] != "550.00" {
		t.Fatalf("price change = %v, want 500.00 -> 550.00", price)
	}
	if _, touched := changes["unitPriceAmount.Strip"]; touched {
		t.Fatalf("an unchanged price was recorded: %v", changes)
	}
}

func TestCreateProduct_FailedAuditRollsBackTheProduct(t *testing.T) {
	ctx := context.Background()
	pool := testutil.NewDatabase(t)
	service := app.NewService(pool, failingAudit{})
	actor := newActor(t, pool, "uji.audit", "Uji Audit")

	if _, err := service.CreateProduct(ctx, actor, productInput(t, "OBT-0001")); err == nil {
		t.Fatal("create succeeded even though the audit event was refused")
	}
	var count int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM ms_products`).Scan(&count); err != nil {
		t.Fatalf("count products: %v", err)
	}
	if count != 0 {
		t.Fatalf("products after rollback = %d, want 0", count)
	}
	if events := auditEvents(t, pool, domain.EntityProduct, newID(t)); len(events) != 0 {
		t.Fatalf("audit rows after rollback = %v, want none", events)
	}
}

func strPtr(value string) *string { return &value }

func moneyPtr(value money.Money) *money.Money { return &value }

// The first receipt is still open when the smallest unit is changed: the change
// must wait for it and then find the movement.
func TestUpdateProduct_WaitsForAnOpenFirstReceipt(t *testing.T) {
	ctx := context.Background()
	service, pool, actor := newService(t)
	created, err := service.CreateProduct(ctx, actor, productInput(t, "OBT-0001"))
	if err != nil {
		t.Fatalf("create product: %v", err)
	}

	// What inventory.Receive does: hold the product, then write the movement.
	receipt, err := pool.Begin(ctx)
	if err != nil {
		t.Fatalf("begin: %v", err)
	}
	defer func() { _ = receipt.Rollback(ctx) }()
	if _, err := receipt.Exec(ctx, `SELECT id FROM ms_products WHERE id = $1 FOR SHARE`, created.ID); err != nil {
		t.Fatalf("hold product: %v", err)
	}
	if _, err := receipt.Exec(ctx, `
		WITH batch AS (
			INSERT INTO stock_batches (id, company_id, product_id, batch_unit_cost)
			SELECT gen_random_uuid(), company_id, $1, 0 FROM ms_warehouses WHERE is_default
			RETURNING id, company_id, product_id
		)
		INSERT INTO stock_movements (id, company_id, warehouse_id, product_id, batch_id,
			quantity, batch_unit_cost, value_amount, reason, movement_date, source_type, source_id)
		SELECT gen_random_uuid(), batch.company_id, w.id, batch.product_id, batch.id,
			1, 0, 0, 'receipt', '2026-12-31', 'test', batch.id
		FROM batch JOIN ms_warehouses w ON w.company_id = batch.company_id AND w.is_default`,
		created.ID); err != nil {
		t.Fatalf("insert stock movement: %v", err)
	}

	update := make(chan error, 1)
	go func() {
		in := productInput(t, "OBT-0001")
		in.Units = []app.ProductUnitInput{
			{ID: created.Units[0].ID, UnitID: seededUnit(t, "Kapsul"), ConversionFactor: 1, SellingPrice: testMoney(t, "500.00")},
			{ID: created.Units[1].ID, UnitID: seededUnit(t, "Strip"), ConversionFactor: 10, SellingPrice: testMoney(t, "4500.00")},
		}
		_, err := service.UpdateProduct(ctx, actor, created.ID, in)
		update <- err
	}()

	deadline := time.Now().Add(10 * time.Second)
	for waiting := 0; waiting == 0; {
		select {
		case err := <-update:
			t.Fatalf("the change did not wait for the receipt (error = %v)", err)
		default:
		}
		if time.Now().After(deadline) {
			t.Fatal("the change neither waited nor finished")
		}
		if err := pool.QueryRow(ctx, `SELECT count(*) FROM pg_stat_activity
			WHERE datname = current_database() AND wait_event_type = 'Lock'`).Scan(&waiting); err != nil {
			t.Fatalf("watch locks: %v", err)
		}
		time.Sleep(10 * time.Millisecond)
	}
	if err := receipt.Commit(ctx); err != nil {
		t.Fatalf("commit: %v", err)
	}
	wantCode(t, <-update, "SMALLEST_UNIT_LOCKED")
}
