# Reset trial journals and stock

Removes **every** journal, stock movement, and batch of **every** company after a trial on the production server, and restarts journal numbering.

## When to use

Only **before go-live**, when the database holds nothing but trial transactions. After the first real transaction, never: correct a mistake with a void (a reversing journal). For training and feature tests use staging (`make stg-up`) instead.

The script covers journals and the stock book. When sales or goods receipts exist, add their tables here before using it, or the books will not match the documents.

## Prerequisites

- The developer's decision to erase the journals and the stock. What is removed can only come back from the backup below.
- Shell access to the server, and the database user and name from its `.env` (never copy that file here).

The commands below have **not yet been run** on a server. The SQL itself is run by an integration test.

## Steps

1. Stop the backend, so nothing is posted meanwhile:

   ```sh
   make dc ENV=prod CMD="stop backend"
   ```

2. Back up the database:

   ```sh
   make -s dc ENV=prod CMD="exec -T postgres pg_dump -U <user> -Fc <database>" > before-reset.dump
   ```

3. Check that the file is not empty (`ls -lh before-reset.dump`), then open the database:

   ```sh
   make dc ENV=prod CMD="exec postgres psql -U <user> -d <database>"
   ```

4. Paste the whole script. It is one transaction: if a statement fails, nothing is removed and the protection stays on.

   ```sql
   BEGIN;
   ALTER TABLE account_journal_lines DISABLE TRIGGER account_journal_lines_no_truncate;
   ALTER TABLE account_journal_entries DISABLE TRIGGER account_journal_entries_no_truncate;
   TRUNCATE account_journal_lines, account_journal_entries, account_journal_sequences;
   ALTER TABLE stock_movements DISABLE TRIGGER stock_movements_no_truncate;
   ALTER TABLE stock_batches DISABLE TRIGGER stock_batches_no_truncate;
   TRUNCATE stock_movements, stock_batches;
   ALTER TABLE stock_movements ENABLE TRIGGER stock_movements_no_truncate;
   ALTER TABLE stock_batches ENABLE TRIGGER stock_batches_no_truncate;
   ALTER TABLE account_journal_lines ENABLE TRIGGER account_journal_lines_no_truncate;
   ALTER TABLE account_journal_entries ENABLE TRIGGER account_journal_entries_no_truncate;
   COMMIT;
   ```

5. Start the backend:

   ```sh
   make dc ENV=prod CMD="start backend"
   ```

## Verify

In `psql`, `SELECT count(*) FROM account_journal_entries;` and `SELECT count(*) FROM stock_movements;` return 0, and `TRUNCATE account_journal_lines;` and `TRUNCATE stock_movements;` are rejected with "is append-only".

## Going back

With the backend stopped:

```sh
make -s dc ENV=prod CMD="exec -T postgres pg_restore -U <user> -d <database> --clean --if-exists" < before-reset.dump
```

The backup holds real configuration and user accounts: keep it private and delete it when the trial is closed.
