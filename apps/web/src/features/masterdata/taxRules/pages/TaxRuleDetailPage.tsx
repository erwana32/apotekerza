import { useParams } from "react-router-dom";

import { PATHS } from "@/paths";
import { PermissionGate } from "@/shared/auth/PermissionGate";
import { EditAction } from "@/shared/components/EditAction";
import { PageError } from "@/shared/components/PageError";
import { PageLoading } from "@/shared/components/PageLoading";
import { PageHeader } from "@/shared/components/PageHeader";
import { RecordMeta } from "@/shared/components/RecordMeta";
import { messageForCode } from "@/shared/errorMessages";
import { formatDecimalString } from "@/shared/format";
import { HistoryPanel } from "@/shared/history/HistoryPanel";
import { Badge } from "@/shared/ui/Badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/Card";
import { DataItem, DataList } from "@/shared/ui/DataList";

import { useTaxRule } from "../hooks/useTaxRules";

/** TaxRuleDetailPage is the read-only view of one rule, with its history. */
export function TaxRuleDetailPage() {
  const { taxRuleId = "" } = useParams<{ taxRuleId: string }>();
  const query = useTaxRule(taxRuleId);

  if (!taxRuleId) {
    return (
      <PageError
        title="Aturan pajak"
        back={{ to: PATHS.masterdata.taxRules.list, label: "Aturan pajak" }}
        message={messageForCode("TAX_RULE_NOT_FOUND")}
      />
    );
  }
  if (query.isLoading) {
    return (
    <PageLoading
      title="Aturan pajak"
      back={{ to: PATHS.masterdata.taxRules.list, label: "Aturan pajak" }}
      label="Memuat aturan pajak…"
    />
  );
  }
  if (query.isError) {
    return (
      <PageError
        title="Aturan pajak"
        back={{ to: PATHS.masterdata.taxRules.list, label: "Aturan pajak" }}
        error={query.error}
        onRetry={() => void query.refetch()}
      />
    );
  }
  const data = query.data;
  if (!data) {
    return (
    <PageLoading
      title="Aturan pajak"
      back={{ to: PATHS.masterdata.taxRules.list, label: "Aturan pajak" }}
      label="Memuat aturan pajak…"
    />
  );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ to: PATHS.masterdata.taxRules.list, label: "Aturan pajak" }}
        title={data.name}
        description={`Tarif ${formatDecimalString(data.ratePercent, 2)}%`}
        actions={
          <PermissionGate permission="masterdata.tax.write">
            <EditAction to={PATHS.masterdata.taxRules.edit(data.id)} />
          </PermissionGate>
        }
        meta={
          <RecordMeta
            createdAt={data.createdAt}
            updatedAt={data.updatedAt}
            createdBy={data.createdBy}
            updatedBy={data.updatedBy}
          />
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Data aturan pajak</CardTitle>
        </CardHeader>
        <CardContent>
          <DataList>
            <DataItem label="Nama">{data.name}</DataItem>
            <DataItem label="Tarif" valueClassName="tabular-nums">{formatDecimalString(data.ratePercent, 2)}%</DataItem>
            <DataItem label="Status"><Badge tone={data.isActive ? "success" : "neutral"}>
                  {data.isActive ? "Aktif" : "Nonaktif"}
                </Badge></DataItem>
          </DataList>
        </CardContent>
      </Card>

      <HistoryPanel entity="tax_rule" entityId={data.id} />
    </div>
  );
}
