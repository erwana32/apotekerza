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

func amount(value string) money.Money { return money.Money{Decimal: decimal.RequireFromString(value)} }

func debit(account SystemKey, value string) JournalLine {
	return JournalLine{Account: account, Debit: amount(value)}
}

func credit(account SystemKey, value string) JournalLine {
	return JournalLine{Account: account, Credit: amount(value)}
}

// cashSale is a cash sale with VAT and its cost, the worked example of the
// design: debit and credit are both 171000.
func cashSale() JournalEntry {
	source := uuid.New()
	return JournalEntry{
		CompanyID:   uuid.New(),
		EntryDate:   time.Date(2026, 12, 31, 0, 0, 0, 0, time.UTC),
		Description: "Penjualan tunai",
		SourceType:  "sale",
		SourceID:    &source,
		Lines: []JournalLine{
			debit(Cash, "111000"),
			credit(SalesRevenue, "100000"),
			credit(VATOutput, "11000"),
			debit(CostOfGoodsSold, "60000"),
			credit(Inventory, "60000"),
		},
	}
}

func TestValidateJournal_AcceptsBalancedJournals(t *testing.T) {
	if err := ValidateJournal(cashSale()); err != nil {
		t.Fatalf("cash sale: %v", err)
	}
	manual := cashSale()
	manual.SourceType, manual.SourceID = "", nil
	// 0.1 + 0.2 = 0.3 must hold exactly: no floating point.
	manual.Lines = []JournalLine{debit(Cash, "0.10"), debit(Cash, "0.20"), credit(SalesRevenue, "0.30")}
	if err := ValidateJournal(manual); err != nil {
		t.Fatalf("journal without a source: %v", err)
	}
}

func TestValidateJournal_Rejects(t *testing.T) {
	cases := []struct {
		name   string
		change func(*JournalEntry)
		code   string
	}{
		{"no lines", func(j *JournalEntry) { j.Lines = nil }, "JOURNAL_UNBALANCED"},
		{"one line", func(j *JournalEntry) { j.Lines = j.Lines[:1] }, "JOURNAL_UNBALANCED"},
		{"off by one cent", func(j *JournalEntry) { j.Lines[0] = debit(Cash, "111000.01") }, "JOURNAL_UNBALANCED"},
		{"unknown account", func(j *JournalEntry) { j.Lines[0] = debit("petty_cash", "111000") }, "ACCOUNT_NOT_FOUND"},
		{"both sides", func(j *JournalEntry) { j.Lines[0].Credit = amount("1") }, "VALIDATION_FAILED"},
		{"neither side", func(j *JournalEntry) { j.Lines[0] = debit(Cash, "0") }, "VALIDATION_FAILED"},
		{"negative amount", func(j *JournalEntry) { j.Lines[0] = debit(Cash, "-111000") }, "VALIDATION_FAILED"},
		{"three decimals", func(j *JournalEntry) { j.Lines[0] = debit(Cash, "111000.001") }, "VALIDATION_FAILED"},
		{"too large", func(j *JournalEntry) { j.Lines[0] = debit(Cash, "10000000000000000") }, "VALIDATION_FAILED"},
		{"no company", func(j *JournalEntry) { j.CompanyID = uuid.Nil }, "VALIDATION_FAILED"},
		{"no date", func(j *JournalEntry) { j.EntryDate = time.Time{} }, "VALIDATION_FAILED"},
		{"no description", func(j *JournalEntry) { j.Description = "" }, "VALIDATION_FAILED"},
		{"untrimmed description", func(j *JournalEntry) { j.Description = " Penjualan" }, "VALIDATION_FAILED"},
		{"long description", func(j *JournalEntry) { j.Description = strings.Repeat("a", 201) }, "VALIDATION_FAILED"},
		{"empty line description", func(j *JournalEntry) { j.Lines[0].Description = new(string) }, "VALIDATION_FAILED"},
		{"long line description", func(j *JournalEntry) {
			long := strings.Repeat("a", 201)
			j.Lines[0].Description = &long
		}, "VALIDATION_FAILED"},
		{"source without id", func(j *JournalEntry) { j.SourceID = nil }, "VALIDATION_FAILED"},
		{"id without source", func(j *JournalEntry) { j.SourceType = "" }, "VALIDATION_FAILED"},
		{"bad source type", func(j *JournalEntry) { j.SourceType = "Sale" }, "VALIDATION_FAILED"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			journal := cashSale()
			tc.change(&journal)
			var domainErr *Error
			if err := ValidateJournal(journal); !errors.As(err, &domainErr) || domainErr.Code() != tc.code {
				t.Fatalf("error = %v, want %s", err, tc.code)
			}
		})
	}
}
