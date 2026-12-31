//go:build integration

package testutil_test

import (
	"context"
	"errors"
	"testing"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/erwana32/apotekerza/internal/platform/ids"
	"github.com/erwana32/apotekerza/internal/platform/testutil"
)

// beforeFinanceAccounts is the last migration before the chart of accounts.
const beforeFinanceAccounts int64 = 20261231091000

func TestMigration_FinanceAccounts_SeedsEveryCompany(t *testing.T) {
	ctx := context.Background()
	pool, dsn := testutil.NewEmptyDatabase(t)
	if err := testutil.MigrateUpTo(ctx, dsn, beforeFinanceAccounts); err != nil {
		t.Fatalf("migrate to the version before: %v", err)
	}
	secondCompany := uuid.New()
	mustExec(t, pool, `INSERT INTO ms_companies (id, name) VALUES ($1, 'Apotek Uji Kedua')`, secondCompany)

	if err := testutil.MigrateUp(ctx, dsn); err != nil {
		t.Fatalf("migrate the rest: %v", err)
	}

	want := map[string]string{
		"cash":               "1-1100 asset Kas",
		"inventory":          "1-1300 asset Persediaan Barang Dagang",
		"accounts_payable":   "2-1100 liability Hutang Dagang",
		"vat_output":         "2-1200 liability PPN Keluaran",
		"sales_revenue":      "4-1000 revenue Penjualan",
		"cost_of_goods_sold": "5-1000 expense Harga Pokok Penjualan",
	}
	for _, company := range []uuid.UUID{ids.DefaultCompanyID, secondCompany} {
		if got := countRows(t, pool, `SELECT count(*) FROM account_accounts WHERE company_id = $1`, company); got != len(want) {
			t.Fatalf("accounts of the company = %d, want %d", got, len(want))
		}
		for key, account := range want {
			got := scalarText(t, pool, `SELECT code || ' ' || account_type || ' ' || name
				FROM account_accounts WHERE company_id = $1 AND system_key = $2`, company, key)
			if got != account {
				t.Errorf("account %s = %q, want %q", key, got, account)
			}
		}
	}
}

func TestAccounts_RejectsInvalidRows(t *testing.T) {
	ctx := context.Background()
	pool := testutil.NewDatabase(t)

	const insert = `INSERT INTO account_accounts (id, company_id, code, name, account_type, system_key, is_active)
		VALUES ($1, $2, $3, $4, $5, $6, $7)`
	cases := []struct {
		name       string
		code       string
		account    string
		accType    string
		systemKey  any
		active     bool
		constraint string
	}{
		{"duplicate code", "1-1100", "Kas Kecil", "asset", nil, true, "account_accounts_company_id_code_key"},
		{"duplicate system key", "1-1101", "Kas Kecil", "asset", "cash", true, "account_accounts_company_id_system_key_key"},
		{"bad code", "11100", "Kas Kecil", "asset", nil, true, "account_accounts_code_format"},
		{"untrimmed name", "1-1101", " Kas Kecil", "asset", nil, true, "account_accounts_name_trimmed"},
		{"empty name", "1-1101", "", "asset", nil, true, "account_accounts_name_length"},
		{"unknown type", "1-1101", "Kas Kecil", "other", nil, true, "account_accounts_account_type_allowed"},
		{"unknown system key", "1-1101", "Kas Kecil", "asset", "petty_cash", true, "account_accounts_system_key_allowed"},
		{"inactive system account", "1-1101", "Kas Kecil", "asset", "cash", false, "account_accounts_system_key_active"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, err := pool.Exec(ctx, insert, uuid.New(), ids.DefaultCompanyID,
				tc.code, tc.account, tc.accType, tc.systemKey, tc.active)
			var pgErr *pgconn.PgError
			if !errors.As(err, &pgErr) || pgErr.ConstraintName != tc.constraint {
				t.Fatalf("error = %v, want a violation of %s", err, tc.constraint)
			}
		})
	}
}
