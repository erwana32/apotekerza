package domain

import (
	"time"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/platform/money"
)

// ReceiptRecord is a posted goods receipt as it is read. Lines is empty in a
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
	CreatedAt         time.Time
	CreatedBy         *UserRef
	Lines             []ReceiptRecordLine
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
	TotalAmount      money.Money
	BatchNumber      *string
	ExpiryDate       *time.Time
}

// UserRef is who created a document.
type UserRef struct {
	ID          uuid.UUID
	DisplayName string
}
