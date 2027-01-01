package domain

import (
	"time"

	"github.com/google/uuid"
	"github.com/shopspring/decimal"

	"github.com/erwana32/apotekerza/internal/platform/money"
)

// ReceiptRecord is a goods receipt as it is read. Lines is empty in a
// list.
type ReceiptRecord struct {
	ID             uuid.UUID
	DocumentNumber string
	Status         string
	// ReceiptDate is a calendar date.
	ReceiptDate       time.Time
	SupplierID        uuid.UUID
	SupplierName      string
	SupplierReference *string
	TotalAmount       money.Money
	// TaxMode and the three sums below are empty in a list. SubtotalAmount is
	// the total without PPN.
	TaxMode        TaxMode
	SubtotalAmount money.Money
	// The header terms; nil or empty on receipts saved before they were kept.
	OrderReference        *string
	InvoiceDate           time.Time
	WarehouseName         *string
	Notes                 *string
	PaymentMethod         PaymentMethod
	TermDays              *int
	DueDate               *time.Time
	InvoiceDiscountAmount money.Money
	OtherCostAmount       money.Money
	CashbackAmount        money.Money
	DiscountAmount        money.Money
	TaxAmount             money.Money
	CreatedAt             time.Time
	CreatedBy             *UserRef
	// The three below are set on a cancelled receipt only.
	CancelReason *string
	CancelledAt  *time.Time
	CancelledBy  *UserRef
	Lines        []ReceiptRecordLine
}

// ReceiptRecordLine is one line of a posted receipt with the names a screen
// shows.
type ReceiptRecordLine struct {
	LineNo           int
	ProductID        uuid.UUID
	ProductCode      string
	ProductName      string
	UnitID           uuid.UUID
	UnitName         string
	ConversionFactor int
	Quantity         money.Quantity
	BaseQuantity     money.Quantity
	BaseUnitName     string
	// UnitPrice is nil on lines saved before prices were recorded.
	UnitPrice      *money.Money
	DiscountType   DiscountType
	DiscountValue  decimal.Decimal
	DiscountAmount money.Money
	TaxRatePercent decimal.Decimal
	TaxAmount      money.Money
	TotalAmount    money.Money
	CostAmount     money.Money
	BatchNumber    *string
	ExpiryDate     *time.Time
}

// UserRef is who created or cancelled a document.
type UserRef struct {
	ID          uuid.UUID
	DisplayName string
}
