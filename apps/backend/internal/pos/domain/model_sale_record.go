package domain

import (
	"time"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/platform/money"
)

// SaleRecord is a posted sale as it is read.
type SaleRecord struct {
	ID             uuid.UUID
	DocumentNumber string
	Status         string
	// SaleDate is a calendar date.
	SaleDate             time.Time
	CreatedAt            time.Time
	CreatedBy            *UserRef
	Subtotal, Tax, Total money.Money
	Tendered, Change     money.Money
	Lines                []SaleRecordLine
}

// SaleRecordLine is one line of a posted sale with the names a screen shows.
type SaleRecordLine struct {
	LineNo                   int
	ProductID                uuid.UUID
	ProductCode, ProductName string
	UnitID                   uuid.UUID
	UnitName                 string
	ConversionFactor         int
	Quantity, BaseQuantity   money.Quantity
	UnitPrice                money.Money
	Subtotal, Tax, Total     money.Money
}

// UserRef is who posted a sale.
type UserRef struct {
	ID          uuid.UUID
	DisplayName string
}
