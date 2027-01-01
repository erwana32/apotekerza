package domain

import (
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
	"github.com/shopspring/decimal"

	"github.com/erwana32/apotekerza/internal/platform/money"
)

func quantity(s string) money.Quantity {
	return money.Quantity{Decimal: decimal.RequireFromString(s)}
}

func amount(s string) money.Money { return money.Money{Decimal: decimal.RequireFromString(s)} }

func validReceipt() GoodsReceipt {
	return GoodsReceipt{
		SupplierID:      uuid.New(),
		ClientRequestID: uuid.New(),
		PaymentMethod:   PaymentCredit,
		TermDays:        30,
		Lines: []ReceiptLine{{
			ProductID: uuid.New(), UnitID: uuid.New(),
			Quantity: quantity("2"), UnitPrice: amount("75000"),
		}},
	}
}

func TestGoodsReceipt_Validate(t *testing.T) {
	tests := []struct {
		name   string
		change func(*GoodsReceipt)
		code   string
		field  string
	}{
		{name: "valid", change: func(*GoodsReceipt) {}},
		{name: "cash", change: func(r *GoodsReceipt) { r.PaymentMethod, r.TermDays = PaymentCash, 0 }},
		{name: "credit without a term", change: func(r *GoodsReceipt) { r.TermDays = 0 },
			code: "VALIDATION_FAILED", field: "termDays"},
		{name: "cash with a term", change: func(r *GoodsReceipt) { r.PaymentMethod = PaymentCash },
			code: "VALIDATION_FAILED", field: "termDays"},
		{name: "no payment method", change: func(r *GoodsReceipt) { r.PaymentMethod = "" },
			code: "VALIDATION_FAILED", field: "paymentMethod"},
		{name: "long order number", change: func(r *GoodsReceipt) { r.OrderReference = strings.Repeat("x", 51) },
			code: "VALIDATION_FAILED", field: "orderReference"},
		{name: "long notes", change: func(r *GoodsReceipt) { r.Notes = strings.Repeat("x", 501) },
			code: "VALIDATION_FAILED", field: "notes"},
		{name: "no supplier", change: func(r *GoodsReceipt) { r.SupplierID = uuid.Nil }, code: "SUPPLIER_REQUIRED"},
		{name: "no request id", change: func(r *GoodsReceipt) { r.ClientRequestID = uuid.Nil },
			code: "VALIDATION_FAILED", field: "clientRequestId"},
		{name: "long reference", change: func(r *GoodsReceipt) { r.SupplierReference = strings.Repeat("x", 51) },
			code: "VALIDATION_FAILED", field: "supplierReference"},
		{name: "no lines", change: func(r *GoodsReceipt) { r.Lines = nil }, code: "VALIDATION_FAILED", field: "lines"},
		{name: "too many lines", change: func(r *GoodsReceipt) { r.Lines = make([]ReceiptLine, MaxReceiptLines+1) },
			code: "VALIDATION_FAILED", field: "lines"},
		{name: "no product", change: func(r *GoodsReceipt) { r.Lines[0].ProductID = uuid.Nil },
			code: "VALIDATION_FAILED", field: "lines[0].productId"},
		{name: "no unit", change: func(r *GoodsReceipt) { r.Lines[0].UnitID = uuid.Nil },
			code: "VALIDATION_FAILED", field: "lines[0].unitId"},
		{name: "zero quantity", change: func(r *GoodsReceipt) { r.Lines[0].Quantity = quantity("0") },
			code: "VALIDATION_FAILED", field: "lines[0].quantity"},
		{name: "five decimals", change: func(r *GoodsReceipt) { r.Lines[0].Quantity = quantity("1.00001") },
			code: "VALIDATION_FAILED", field: "lines[0].quantity"},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			receipt := validReceipt()
			test.change(&receipt)
			wantError(t, receipt.Validate(), test.code, test.field)
		})
	}
}

func TestGoodsReceipt_NormalizedTrimsWithoutChangingTheOriginal(t *testing.T) {
	receipt := validReceipt()
	receipt.SupplierReference = "  SJ-1 "
	receipt.Lines[0].BatchNumber = " B-001 "

	got := receipt.Normalized()
	if got.SupplierReference != "SJ-1" || got.Lines[0].BatchNumber != "B-001" {
		t.Fatalf("normalized = %q, %q", got.SupplierReference, got.Lines[0].BatchNumber)
	}
	if receipt.Lines[0].BatchNumber != " B-001 " {
		t.Fatal("the original line was changed")
	}
}

func TestGoodsReceipt_PriceUsesTheRateOfEachProduct(t *testing.T) {
	receipt := validReceipt()
	receipt.TaxMode = TaxExcluded
	taxed := receipt.Lines[0]
	taxed.ProductID, taxed.DiscountType = uuid.New(), DiscountPercent
	receipt.Lines[0].DiscountType = DiscountPercent
	receipt.Lines = append(receipt.Lines, taxed)

	got, err := receipt.Price(map[uuid.UUID]TaxRule{
		taxed.ProductID: {ID: uuid.New(), RatePercent: decimal.NewFromInt(11)},
	})
	if err != nil {
		t.Fatalf("price: %v", err)
	}
	if s := summary(got); s != "150000/0/0/150000 150000/0/16500/166500 300000/0/16500/316500" {
		t.Errorf("pricing = %s", s)
	}
}

func TestCheckSupplier(t *testing.T) {
	tests := []struct {
		name     string
		supplier *Supplier
		code     string
	}{
		{name: "active supplier", supplier: &Supplier{IsSupplier: true, IsActive: true}},
		{name: "unknown", code: "SUPPLIER_REQUIRED"},
		{name: "customer only", supplier: &Supplier{IsActive: true}, code: "SUPPLIER_REQUIRED"},
		{name: "inactive", supplier: &Supplier{IsSupplier: true}, code: "SUPPLIER_REQUIRED"},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			wantError(t, CheckSupplier(test.supplier), test.code, "")
		})
	}
}

func TestConvertLines(t *testing.T) {
	product, box, strip := uuid.New(), uuid.New(), uuid.New()
	products := map[uuid.UUID]bool{product: true}
	factors := map[UnitKey]int{{ProductID: product, UnitID: box}: 100}
	line := ReceiptLine{ProductID: product, UnitID: box, Quantity: quantity("2.5")}

	got, err := ConvertLines([]ReceiptLine{line}, products, factors)
	if err != nil {
		t.Fatalf("convert: %v", err)
	}
	if got[0].ConversionFactor != 100 || !got[0].BaseQuantity.Equal(decimal.RequireFromString("250")) {
		t.Fatalf("converted = %d, %s, want 100, 250", got[0].ConversionFactor, got[0].BaseQuantity)
	}

	otherUnit := line
	otherUnit.UnitID = strip
	_, err = ConvertLines([]ReceiptLine{line, otherUnit}, products, factors)
	wantError(t, err, "VALIDATION_FAILED", "lines[1].unitId")

	unknown := line
	unknown.ProductID = uuid.New()
	_, err = ConvertLines([]ReceiptLine{unknown}, products, factors)
	wantError(t, err, "PRODUCT_NOT_FOUND", "lines[0].productId")
}

func TestReceiptNumber(t *testing.T) {
	date := time.Date(2027, 1, 31, 0, 0, 0, 0, time.UTC)
	if got := ReceiptNumber(date, 7); got != "PB/2027/01/00007" {
		t.Errorf("number = %s", got)
	}
	if got := ReceiptNumber(date, 100000); got != "PB/2027/01/100000" {
		t.Errorf("number = %s", got)
	}
	if got, want := ReceiptPeriod(date), time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC); !got.Equal(want) {
		t.Errorf("period = %s, want %s", got, want)
	}
}

func TestReceiptDate_IsTheDayInJakarta(t *testing.T) {
	// 18.00 UTC is 01.00 the next day in Jakarta.
	got := ReceiptDate(time.Date(2026, 12, 31, 18, 0, 0, 0, time.UTC))
	if want := time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC); !got.Equal(want) {
		t.Errorf("date = %s, want %s", got, want)
	}
}

func TestJournalDescription_FitsTheJournal(t *testing.T) {
	got := JournalDescription("PB/2027/01/00001", "PBF Contoh")
	if got != "Penerimaan barang PB/2027/01/00001 - PBF Contoh" {
		t.Errorf("description = %q", got)
	}
	if long := JournalDescription("PB/2027/01/00001", strings.Repeat("é", 300)); len([]rune(long)) != 200 {
		t.Errorf("length = %d, want 200", len([]rune(long)))
	}
}

// wantError checks the code and, if given, the field detail; an empty code means
// no error.
func wantError(t *testing.T, err error, code, field string) {
	t.Helper()
	if code == "" {
		if err != nil {
			t.Fatalf("error = %v, want none", err)
		}
		return
	}
	var domainErr *Error
	if !errors.As(err, &domainErr) || domainErr.Code() != code {
		t.Fatalf("error = %v, want %s", err, code)
	}
	if field != "" && domainErr.Detail()["field"] != field {
		t.Fatalf("field = %v, want %s", domainErr.Detail()["field"], field)
	}
}

func TestGoodsReceipt_DatesAndDueDate(t *testing.T) {
	today := time.Date(2027, 1, 10, 0, 0, 0, 0, time.UTC)
	got, err := GoodsReceipt{PaymentMethod: PaymentCredit, TermDays: 30}.Dated(today)
	if err != nil || !got.ReceiptDate.Equal(today) || !got.InvoiceDate.Equal(today) {
		t.Fatalf("defaults = %+v, %v", got, err)
	}
	if due := got.DueDate(); due == nil || due.Format(time.DateOnly) != "2027-02-09" {
		t.Errorf("due = %v", got.DueDate())
	}
	if (GoodsReceipt{PaymentMethod: PaymentCash}).DueDate() != nil {
		t.Error("cash has a due date")
	}
	yearAgo := today.AddDate(-1, 0, 0)
	if _, err := (GoodsReceipt{ReceiptDate: yearAgo}).Dated(today); err != nil {
		t.Errorf("a year ago: %v", err)
	}
	_, err = GoodsReceipt{ReceiptDate: yearAgo.AddDate(0, 0, -1)}.Dated(today)
	wantError(t, err, "VALIDATION_FAILED", "receiptDate")
	_, err = GoodsReceipt{InvoiceDate: yearAgo.AddDate(0, 0, -1)}.Dated(today)
	wantError(t, err, "VALIDATION_FAILED", "invoiceDate")

	expiry := today.AddDate(0, 0, -1)
	expired := GoodsReceipt{ReceiptDate: expiry.AddDate(0, 0, -5), Lines: []ReceiptLine{{ExpiryDate: &expiry}}}
	wantError(t, expired.CheckExpiry(today), "BATCH_EXPIRED", "lines[0].expiryDate")
	expired.Lines[0].ExpiryDate = &today
	wantError(t, expired.CheckExpiry(today), "", "")

	tomorrow := today.AddDate(0, 0, 1)
	_, err = GoodsReceipt{ReceiptDate: tomorrow}.Dated(today)
	wantError(t, err, "VALIDATION_FAILED", "receiptDate")
	_, err = GoodsReceipt{InvoiceDate: tomorrow}.Dated(today)
	wantError(t, err, "VALIDATION_FAILED", "invoiceDate")
}
