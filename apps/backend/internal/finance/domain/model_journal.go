package domain

import (
	"fmt"
	"regexp"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
	"github.com/shopspring/decimal"

	"github.com/erwana32/apotekerza/internal/platform/money"
)

// SystemKey is the fixed role by which code finds an account, whatever the
// account's code and name (account_accounts.system_key).
type SystemKey string

// The accounts code can post to. The migration repeats them as a CHECK.
const (
	Cash            SystemKey = "cash"
	Inventory       SystemKey = "inventory"
	AccountsPayable SystemKey = "accounts_payable"
	VATOutput       SystemKey = "vat_output"
	SalesRevenue    SystemKey = "sales_revenue"
	CostOfGoodsSold SystemKey = "cost_of_goods_sold"
)

var systemKeys = []SystemKey{Cash, Inventory, AccountsPayable, VATOutput, SalesRevenue, CostOfGoodsSold}

// maxDescriptionLength matches the CHECKs on the journal headers and lines.
const maxDescriptionLength = 200

var sourceTypePattern = regexp.MustCompile(`^[a-z_]+$`)

// amountLimit is the first value that no longer fits numeric(18,2).
var amountLimit = decimal.New(1, 16)

// JournalLine is one side of a journal: exactly one of Debit and Credit is
// above zero.
type JournalLine struct {
	Account     SystemKey
	Debit       money.Money
	Credit      money.Money
	Description *string
}

// JournalEntry is a journal before it is posted.
type JournalEntry struct {
	CompanyID uuid.UUID
	// EntryDate is the accounting date in Asia/Jakarta; only the calendar date
	// counts, and it sets the month of the journal number.
	EntryDate   time.Time
	Description string
	// SourceType and SourceID name the document that caused the journal. Both
	// are set or both are empty.
	SourceType string
	SourceID   *uuid.UUID
	Lines      []JournalLine
}

// ValidateJournal enforces the rules of a journal before anything is written.
// Amounts are never rounded here: an amount with more than two decimals is the
// caller's mistake and is rejected.
func ValidateJournal(j JournalEntry) error {
	if j.CompanyID == uuid.Nil {
		return ErrValidation("companyId", "is required")
	}
	if j.EntryDate.IsZero() {
		return ErrValidation("entryDate", "is required")
	}
	if err := validateDescription("description", j.Description); err != nil {
		return err
	}
	if (j.SourceType == "") != (j.SourceID == nil) {
		return ErrValidation("sourceType", "source type and source id go together")
	}
	if j.SourceType != "" && !sourceTypePattern.MatchString(j.SourceType) {
		return ErrValidation("sourceType", "may hold lowercase letters and underscores only")
	}
	if len(j.Lines) < 2 {
		return ErrJournalUnbalanced
	}

	debit, credit := decimal.Zero, decimal.Zero
	for i, line := range j.Lines {
		if err := validateLine(i, line); err != nil {
			return err
		}
		debit = debit.Add(line.Debit.Decimal)
		credit = credit.Add(line.Credit.Decimal)
	}
	if !debit.Equal(credit) {
		return ErrJournalUnbalanced
	}
	return nil
}

func validateDescription(field, description string) error {
	if description != strings.TrimSpace(description) {
		return ErrValidation(field, "must not have leading or trailing spaces")
	}
	if n := utf8.RuneCountInString(description); n < 1 || n > maxDescriptionLength {
		return ErrValidation(field, "must be 1 to 200 characters")
	}
	return nil
}

func validateLine(i int, line JournalLine) error {
	field := func(name string) string { return fmt.Sprintf("lines[%d].%s", i, name) }
	if !slices.Contains(systemKeys, line.Account) {
		return ErrAccountNotFound
	}
	if line.Description != nil {
		if err := validateDescription(field("description"), *line.Description); err != nil {
			return err
		}
	}
	for _, side := range []struct {
		name   string
		amount decimal.Decimal
	}{{"debit", line.Debit.Decimal}, {"credit", line.Credit.Decimal}} {
		name, amount := side.name, side.amount
		switch {
		case amount.IsNegative():
			return ErrValidation(field(name), "must not be negative")
		case !amount.Equal(amount.Round(money.MoneyScale)):
			return ErrValidation(field(name), "must have at most 2 decimals")
		case amount.GreaterThanOrEqual(amountLimit):
			return ErrValidation(field(name), "is too large")
		}
	}
	if line.Debit.IsPositive() == line.Credit.IsPositive() {
		return ErrValidation(field("debit"), "exactly one of debit and credit must be above zero")
	}
	return nil
}
