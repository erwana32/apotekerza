//go:build integration

package testutil_test

import (
	"context"
	"os"
	"strings"
	"testing"

	"github.com/erwana32/apotekerza/internal/platform/testutil"
)

// runbookSQL returns the ```sql block of the reset runbook, so the script people
// paste on a server is the script this test runs.
func runbookSQL(t *testing.T) string {
	t.Helper()
	content, err := os.ReadFile("../../../../../docs/runbooks/reset-trial-data.md")
	if err != nil {
		t.Fatalf("read the runbook: %v", err)
	}
	_, after, found := strings.Cut(string(content), "```sql\n")
	script, _, closed := strings.Cut(after, "```")
	if !found || !closed {
		t.Fatal("the runbook has no sql block")
	}
	return script
}

func TestResetTrialData_ErasesJournalsAndKeepsProtection(t *testing.T) {
	ctx := context.Background()
	pool := testutil.NewDatabase(t)
	balanced := []journalLine{
		{accountID(t, pool, "cash"), "100.00", "0"},
		{accountID(t, pool, "sales_revenue"), "0", "100.00"},
	}
	if _, err := postRaw(t, pool, "JU/2026/12/00001", nil, balanced...); err != nil {
		t.Fatalf("post: %v", err)
	}

	mustExec(t, pool, runbookSQL(t))

	if got := countRows(t, pool, `SELECT count(*) FROM account_journal_entries`); got != 0 {
		t.Fatalf("journals after the reset = %d, want 0", got)
	}
	if got := countRows(t, pool, `SELECT count(*) FROM account_accounts`); got != 6 {
		t.Fatalf("accounts after the reset = %d, want 6", got)
	}
	// TRUNCATE ... CASCADE on the headers also hits the lines, whose trigger
	// would reject it alone, so look at every trigger itself.
	if got := countRows(t, pool, `SELECT count(*) FROM pg_trigger WHERE tgenabled = 'O' AND tgname IN (
		'account_journal_entries_no_update_delete', 'account_journal_entries_no_truncate',
		'account_journal_lines_no_update_delete', 'account_journal_lines_no_truncate')`); got != 4 {
		t.Fatalf("enabled append-only triggers = %d, want 4", got)
	}
	for _, statement := range []string{
		`TRUNCATE account_journal_lines`,
		`TRUNCATE account_journal_entries CASCADE`,
	} {
		if _, err := pool.Exec(ctx, statement); err == nil {
			t.Fatalf("%s succeeded after the reset, want the protection back on", statement)
		}
	}
}
