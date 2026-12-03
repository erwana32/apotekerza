import { useState } from "react";

import { PATHS } from "@/paths";
import { PermissionGate } from "@/shared/auth/PermissionGate";
import { CreateAction } from "@/shared/components/CreateAction";
import { EditAction } from "@/shared/components/EditAction";
import { PageHeader } from "@/shared/components/PageHeader";
import { downloadCsv } from "@/shared/csv";
import { formatDecimalString } from "@/shared/format";
import { FlashNotice } from "@/shared/list/FlashNotice";
import { ListPager } from "@/shared/list/ListPager";
import { usePagedRows } from "@/shared/list/usePagedRows";
import { ListToolbar } from "@/shared/list/ListToolbar";
import { Badge } from "@/shared/ui/Badge";
import { Card, CardContent } from "@/shared/ui/Card";
import { Label } from "@/shared/ui/Label";
import { Select } from "@/shared/ui/Select";
import { Spinner } from "@/shared/ui/Spinner";
import { TextLink } from "@/shared/ui/TextLink";
import { ListError } from "@/shared/list/ListError";
import { ListEmpty } from "@/shared/list/ListEmpty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow, NumberCell, NumberHeaderCell
} from "@/shared/ui/Table";

import { useTaxRuleList } from "../hooks/useTaxRules";

type StatusFilter = "all" | "active" | "inactive";

/** The rate is a decimal percent string; display keeps it a string (id-ID). */
function rateLabel(ratePercent: string): string {
  return `${formatDecimalString(ratePercent, 2)}%`;
}

/**
 * TaxRuleListPage is the list view of tax rules (ADR-0010). ListTaxRules is
 * unpaged, so search and status are applied to the loaded rows; CSV export
 * covers those rows and print uses the shared button.
 */
export function TaxRuleListPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const query = useTaxRuleList();
  const rules = query.data?.items ?? [];
  const filtered = rules.filter((rule) => {
    const matchesSearch = rule.name.toLowerCase().includes(search.trim().toLowerCase());
    const matchesStatus =
      status === "all" || (status === "active" ? rule.isActive : !rule.isActive);
    return matchesSearch && matchesStatus;
  });
  const pager = usePagedRows({
    rows: filtered,
    hasMore: false,
    isFetchingMore: false,
    fetchMore: () => undefined,
    resetKey: JSON.stringify([search, status]),
  });

  const exportCsv = () => {
    downloadCsv(
      "aturan-pajak.csv",
      ["Nama", "Tarif", "Status", "Dibuat oleh", "Diubah oleh"],
      filtered.map((rule) => [
        rule.name,
        rateLabel(rule.ratePercent),
        rule.isActive ? "Aktif" : "Nonaktif",
        rule.createdBy?.displayName ?? "Sistem",
        rule.updatedBy?.displayName ?? "Sistem",
      ]),
    );
  };

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="Aturan pajak"
        actions={
          <PermissionGate permission="masterdata.tax.write">
            <CreateAction to={PATHS.masterdata.taxRules.create} label="Aturan pajak baru" />
          </PermissionGate>
        }
      />

      <FlashNotice />

      <ListToolbar
        search={{
          value: search,
          onChange: setSearch,
          label: "Cari aturan pajak",
          placeholder: "Nama aturan pajak",
        }}
        filter={{
          onReset: () => setStatus("all"),
          active:
            status === "all"
              ? []
              : [
                  {
                    key: "status",
                    label: `Status: ${status === "active" ? "Aktif" : "Nonaktif"}`,
                    onRemove: () => setStatus("all"),
                  },
                ],
          fields: (
            <div>
              <Label htmlFor="tax-rule-status">Status</Label>
              <Select
                id="tax-rule-status"
                className="mt-1"
                value={status}
                onChange={(event) => setStatus(event.target.value as StatusFilter)}
              >
                <option value="all">Semua</option>
                <option value="active">Aktif</option>
                <option value="inactive">Nonaktif</option>
              </Select>
            </div>
          ),
        }}
        onExportCsv={exportCsv}
        exportDisabled={filtered.length === 0}
      />

      {query.isLoading ? (
        <Spinner label="Memuat aturan pajak…" />
      ) : query.isError ? (
        <ListError error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <Card className="flex min-h-0 flex-col overflow-hidden">
          <CardContent className="flex min-h-0 flex-col p-0">
            {rules.length === 0 ? (
              <ListEmpty
                noun="aturan pajak"
                hasFilter={false}
                onReset={() => undefined}
                create={
                  <PermissionGate permission="masterdata.tax.write">
                    <CreateAction to={PATHS.masterdata.taxRules.create} label="Aturan pajak baru" variant="secondary" />
                  </PermissionGate>
                }
              />
            ) : filtered.length === 0 ? (
              <ListEmpty
                noun="aturan pajak"
                hasFilter
                onReset={() => {
                  setSearch("");
                  setStatus("all");
                }}
              />
            ) : (
              <Table stickyHeader scrollX fill>
                <TableHead>
                  <TableRow>
                    <NumberHeaderCell />
                    <TableHeaderCell>Nama</TableHeaderCell>
                    <TableHeaderCell className="text-right">Tarif</TableHeaderCell>
                    <TableHeaderCell>Status</TableHeaderCell>
                    <TableHeaderCell>Dibuat oleh</TableHeaderCell>
                    <TableHeaderCell>Diubah oleh</TableHeaderCell>
                    <TableHeaderCell className="text-right">Aksi</TableHeaderCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {pager.rows.map((rule, index) => (
                    <TableRow key={rule.id}>
                      <NumberCell index={pager.offset + index} />
                      <TableCell>
                        <TextLink to={PATHS.masterdata.taxRules.detail(rule.id)}
                        >
                          {rule.name}
                        </TextLink>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {rateLabel(rule.ratePercent)}
                      </TableCell>
                      <TableCell>
                        <Badge tone={rule.isActive ? "success" : "neutral"}>
                          {rule.isActive ? "Aktif" : "Nonaktif"}
                        </Badge>
                      </TableCell>
                      <TableCell>{rule.createdBy?.displayName ?? "Sistem"}</TableCell>
                      <TableCell>{rule.updatedBy?.displayName ?? "Sistem"}</TableCell>
                      <TableCell className="text-right">
                        <PermissionGate permission="masterdata.tax.write">
                          <EditAction compact to={PATHS.masterdata.taxRules.edit(rule.id)} subject={rule.name} />
                        </PermissionGate>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      <ListPager pager={pager} />
    </div>
  );
}
