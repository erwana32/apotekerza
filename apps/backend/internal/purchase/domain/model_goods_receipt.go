package domain

import (
	"fmt"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/shopspring/decimal"

	"github.com/erwana32/apotekerza/internal/platform/money"
)

// MaxReceiptLines bounds one goods receipt, and with it one transaction.
const MaxReceiptLines = 100

// maxSupplierReferenceLength matches the CHECK on purchase_goods_receipts.
const maxSupplierReferenceLength = 50

// The names a goods receipt has in the stock book, the journal, and the audit
// trail.
const (
	SourceGoodsReceipt = "goods_receipt"
	EntityGoodsReceipt = "goods_receipt"
	ActionCreate       = "create"
	ActionCancel       = "cancel"

	StatusPosted    = "posted"
	StatusCancelled = "cancelled"
)

// maxJournalDescriptionLength is the limit finance puts on a description.
const maxJournalDescriptionLength = 200

// jakarta is WIB, which has no daylight saving time.
var jakarta = time.FixedZone("WIB", 7*60*60)

// GoodsReceipt is a goods receipt as entered, before it is posted.
type GoodsReceipt struct {
	SupplierID uuid.UUID
	// SupplierReference is the supplier's delivery note or invoice number, or
	// empty.
	SupplierReference string
	// ClientRequestID makes a repeated request return the first receipt.
	ClientRequestID uuid.UUID
	TaxMode         TaxMode
	// TaxAmount corrects the computed PPN to the supplier's, or is nil.
	TaxAmount *money.Money
	Lines     []ReceiptLine

	// OrderReference is the number of the purchase order, or empty.
	OrderReference string
	Notes          string
	// ReceiptDate and InvoiceDate are calendar dates; zero means today for the
	// first and the receipt date for the second.
	ReceiptDate time.Time
	InvoiceDate time.Time
	// WarehouseID is zero for the default warehouse.
	WarehouseID   uuid.UUID
	PaymentMethod PaymentMethod
	// TermDays is how long a credit purchase may stay unpaid; zero for cash.
	TermDays int
	// The amounts of the whole invoice.
	DiscountType  DiscountType
	DiscountValue decimal.Decimal
	OtherCost     money.Money
	Cashback      money.Money
}

// PaymentMethod says whether the goods are owed or already paid.
type PaymentMethod string

// The values match the CHECK on purchase_goods_receipts.payment_method.
const (
	PaymentCash   PaymentMethod = "cash"
	PaymentCredit PaymentMethod = "credit"
)

const (
	maxNotesLength = 500
	maxTermDays    = 365
)

// Dated fills the two dates that were left empty and checks them: neither may be
// after today, nor more than a year before it (a mistyped year would post a
// receipt that cannot be taken back).
func (r GoodsReceipt) Dated(today time.Time) (GoodsReceipt, error) {
	if r.ReceiptDate.IsZero() {
		r.ReceiptDate = today
	}
	if r.InvoiceDate.IsZero() {
		r.InvoiceDate = r.ReceiptDate
	}
	if r.ReceiptDate.After(today) {
		return r, ErrValidation("receiptDate", "must not be after today")
	}
	if r.InvoiceDate.After(today) {
		return r, ErrValidation("invoiceDate", "must not be after today")
	}
	earliest := today.AddDate(-1, 0, 0)
	if r.ReceiptDate.Before(earliest) {
		return r, ErrValidation("receiptDate", "must not be more than a year ago")
	}
	if r.InvoiceDate.Before(earliest) {
		return r, ErrValidation("invoiceDate", "must not be more than a year ago")
	}
	return r, nil
}

// CheckExpiry refuses a batch that has expired by today, also on a receipt dated
// earlier; inventory only compares with the receipt date.
func (r GoodsReceipt) CheckExpiry(today time.Time) error {
	for i, line := range r.Lines {
		if line.ExpiryDate != nil && line.ExpiryDate.Before(today) {
			return ErrBatchExpired.withDetail("field", lineField(i, "expiryDate"))
		}
	}
	return nil
}

// DueDate is when a credit purchase must be paid, or nil for cash.
func (r GoodsReceipt) DueDate() *time.Time {
	if r.PaymentMethod != PaymentCredit {
		return nil
	}
	due := r.InvoiceDate.AddDate(0, 0, r.TermDays)
	return &due
}

// ReceiptLine is one received lot as entered: a quantity in one of the
// product's units, the price of one unit, and the discount. Whether a batch number and
// expiry date are required is checked by inventory.Receive.
type ReceiptLine struct {
	ProductID     uuid.UUID
	UnitID        uuid.UUID
	Quantity      money.Quantity
	UnitPrice     money.Money
	DiscountType  DiscountType
	DiscountValue decimal.Decimal
	BatchNumber   string
	ExpiryDate    *time.Time
}

// TaxRule is the PPN rule of a product at the time of receiving.
type TaxRule struct {
	ID          uuid.UUID
	RatePercent decimal.Decimal
}

// Price computes the money of the receipt. taxRules holds the rule of every
// product that has one.
func (r GoodsReceipt) Price(taxRules map[uuid.UUID]TaxRule) (Pricing, error) {
	lines := make([]PriceLine, len(r.Lines))
	for i, line := range r.Lines {
		lines[i] = PriceLine{
			Quantity: line.Quantity, UnitPrice: line.UnitPrice,
			DiscountType: line.DiscountType, DiscountValue: line.DiscountValue,
			TaxRatePercent: taxRules[line.ProductID].RatePercent,
		}
	}
	return PriceReceipt(r.TaxMode, lines, r.TaxAmount, InvoiceAmounts{
		DiscountType: r.DiscountType, DiscountValue: r.DiscountValue,
		OtherCost: r.OtherCost, Cashback: r.Cashback,
	})
}

// ConvertedLine is a line with its quantity in the product's smallest unit.
type ConvertedLine struct {
	ReceiptLine
	ConversionFactor int
	BaseQuantity     money.Quantity
}

// UnitKey names one unit of one product.
type UnitKey struct {
	ProductID, UnitID uuid.UUID
}

// Supplier is what a receipt needs to know about a contact.
type Supplier struct {
	IsSupplier bool
	IsActive   bool
}

// Normalized returns the receipt with surrounding spaces removed from the typed
// texts.
func (r GoodsReceipt) Normalized() GoodsReceipt {
	r.SupplierReference = strings.TrimSpace(r.SupplierReference)
	r.OrderReference = strings.TrimSpace(r.OrderReference)
	r.Notes = strings.TrimSpace(r.Notes)
	lines := make([]ReceiptLine, len(r.Lines))
	for i, line := range r.Lines {
		line.BatchNumber = strings.TrimSpace(line.BatchNumber)
		lines[i] = line
	}
	r.Lines = lines
	return r
}

// Validate checks what needs no database. Values are never rounded: too many
// decimals are the caller's mistake.
func (r GoodsReceipt) Validate() error {
	if r.SupplierID == uuid.Nil {
		return ErrSupplierRequired
	}
	if r.ClientRequestID == uuid.Nil {
		return ErrValidation("clientRequestId", "is required")
	}
	if utf8.RuneCountInString(r.SupplierReference) > maxSupplierReferenceLength {
		return ErrValidation("supplierReference", "must be at most 50 characters")
	}
	if utf8.RuneCountInString(r.OrderReference) > maxSupplierReferenceLength {
		return ErrValidation("orderReference", "must be at most 50 characters")
	}
	if utf8.RuneCountInString(r.Notes) > maxNotesLength {
		return ErrValidation("notes", "must be at most 500 characters")
	}
	switch r.PaymentMethod {
	case PaymentCash:
		if r.TermDays != 0 {
			return ErrValidation("termDays", "belongs to a credit purchase only")
		}
	case PaymentCredit:
		if r.TermDays < 1 || r.TermDays > maxTermDays {
			return ErrValidation("termDays", "must be from 1 to 365")
		}
	default:
		return ErrValidation("paymentMethod", "must be cash or credit")
	}
	if err := r.ValidatePricing(); err != nil {
		return err
	}
	for i, line := range r.Lines {
		if line.UnitID == uuid.Nil {
			return ErrValidation(lineField(i, "unitId"), "is required")
		}
	}
	return nil
}

// ValidatePricing checks what pricing the lines needs: enough to preview a
// receipt before the supplier, units, and batches are filled in.
func (r GoodsReceipt) ValidatePricing() error {
	if len(r.Lines) == 0 {
		return ErrValidation("lines", "at least one line is required")
	}
	if len(r.Lines) > MaxReceiptLines {
		return ErrValidation("lines", "at most 100 lines")
	}
	for i, line := range r.Lines {
		switch {
		case line.ProductID == uuid.Nil:
			return ErrValidation(lineField(i, "productId"), "is required")
		case !line.Quantity.IsPositive():
			return ErrValidation(lineField(i, "quantity"), "must be above zero")
		case !line.Quantity.Equal(line.Quantity.Round(money.QuantityScale)):
			return ErrValidation(lineField(i, "quantity"), "must have at most 4 decimals")
		}
	}
	return nil
}

// CheckSupplier checks the contact of a receipt; nil means there is none.
func CheckSupplier(supplier *Supplier) error {
	if supplier == nil || !supplier.IsSupplier || !supplier.IsActive {
		return ErrSupplierRequired
	}
	return nil
}

// CheckProducts returns the first line whose product does not exist.
func CheckProducts(lines []ReceiptLine, products map[uuid.UUID]bool) error {
	for i, line := range lines {
		if !products[line.ProductID] {
			return ErrProductNotFound.withDetail("field", lineField(i, "productId"))
		}
	}
	return nil
}

// ConvertLines turns each line's quantity into the product's smallest unit.
// products holds every product of the lines that exists, and factors the
// conversion factor of each of their units.
func ConvertLines(lines []ReceiptLine, products map[uuid.UUID]bool, factors map[UnitKey]int) ([]ConvertedLine, error) {
	converted := make([]ConvertedLine, len(lines))
	for i, line := range lines {
		if !products[line.ProductID] {
			return nil, ErrProductNotFound.withDetail("field", lineField(i, "productId"))
		}
		factor := factors[UnitKey{ProductID: line.ProductID, UnitID: line.UnitID}]
		if factor < 1 {
			return nil, ErrValidation(lineField(i, "unitId"), "is not a unit of the product")
		}
		converted[i] = ConvertedLine{
			ReceiptLine:      line,
			ConversionFactor: factor,
			BaseQuantity:     line.Quantity.MultipliedBy(factor),
		}
	}
	return converted, nil
}

func lineField(i int, name string) string { return fmt.Sprintf("lines[%d].%s", i, name) }

// ReceiptPeriod is the first day of the month of a receipt date, the key of the
// number counter.
func ReceiptPeriod(receiptDate time.Time) time.Time {
	year, month, _ := receiptDate.Date()
	return time.Date(year, month, 1, 0, 0, 0, 0, time.UTC)
}

// ReceiptNumber formats a document number, PB/YYYY/MM/NNNNN. A month with more
// than 99999 receipts gets a longer number, never a shortened one.
func ReceiptNumber(receiptDate time.Time, sequence int32) string {
	return fmt.Sprintf("PB/%s/%05d", receiptDate.Format("2006/01"), sequence)
}

// ReceiptDate is the calendar date of a moment in Asia/Jakarta, as a UTC
// midnight, which is how dates are stored.
func ReceiptDate(now time.Time) time.Time {
	year, month, day := now.In(jakarta).Date()
	return time.Date(year, month, day, 0, 0, 0, 0, time.UTC)
}

// JournalDescription is the Indonesian text of a receipt's journal.
func JournalDescription(number, supplierName string) string {
	return journalText(fmt.Sprintf("Penerimaan barang %s - %s", number, supplierName))
}

// CancellationDescription is the Indonesian text of the reversing journal.
func CancellationDescription(number, supplierName string) string {
	return journalText(fmt.Sprintf("Pembatalan penerimaan barang %s - %s", number, supplierName))
}

// journalText cuts a description to what a journal takes.
func journalText(description string) string {
	text := []rune(description)
	if len(text) > maxJournalDescriptionLength {
		text = text[:maxJournalDescriptionLength]
	}
	return strings.TrimSpace(string(text))
}
