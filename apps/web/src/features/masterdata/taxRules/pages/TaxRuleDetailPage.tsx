import { Link, useParams } from "react-router-dom";

import { PATHS } from "@/paths";
import { PermissionGate } from "@/shared/auth/PermissionGate";
import { PageHeader } from "@/shared/components/PageHeader";
import { messageForError } from "@/shared/errorMessages";
import { formatDateTime, formatDecimalString } from "@/shared/format";
import { HistoryPanel } from "@/shared/history/HistoryPanel";
import { Alert } from "@/shared/ui/Alert";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/Card";
import { Spinner } from "@/shared/ui/Spinner";

import { useTaxRule } from "../hooks/useTaxRules";

/** TaxRuleDetailPage is the read-only view of one rule, with its history. */
export function TaxRuleDetailPage() {
  const { taxRuleId = "" } = useParams<{ taxRuleId: string }>();
  const query = useTaxRule(taxRuleId);

  if (!taxRuleId) {
    return <Alert>Aturan pajak tidak ditemukan.</Alert>;
  }
  if (query.isLoading) {
    return <Spinner label="Memuat aturan pajak…" />;
  }
  if (query.isError) {
    return <Alert>{messageForError(query.error)}</Alert>;
  }
  const data = query.data;
  if (!data) {
    return <Spinner label="Memuat aturan pajak…" />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={data.name}
        description={`Tarif ${formatDecimalString(data.ratePercent, 2)}%`}
        actions={
          <PermissionGate permission="masterdata.tax.write">
            <Button asChild>
              <Link to={PATHS.masterdata.taxRules.edit(data.id)}>Ubah</Link>
            </Button>
          </PermissionGate>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Data aturan pajak</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-sm text-ink-muted">Nama</dt>
              <dd className="mt-1 text-sm text-ink">{data.name}</dd>
            </div>
            <div>
              <dt className="text-sm text-ink-muted">Tarif</dt>
              <dd className="mt-1 text-sm tabular-nums text-ink">
                {formatDecimalString(data.ratePercent, 2)}%
              </dd>
            </div>
            <div>
              <dt className="text-sm text-ink-muted">Status</dt>
              <dd className="mt-1">
                <Badge tone={data.isActive ? "success" : "neutral"}>
                  {data.isActive ? "Aktif" : "Nonaktif"}
                </Badge>
              </dd>
            </div>
            <div>
              <dt className="text-sm text-ink-muted">Dibuat</dt>
              <dd className="mt-1 text-sm text-ink">{formatDateTime(data.createdAt)}</dd>
            </div>
            <div>
              <dt className="text-sm text-ink-muted">Dibuat oleh</dt>
              <dd className="mt-1 text-sm text-ink">{data.createdBy?.displayName ?? "Sistem"}</dd>
            </div>
            <div>
              <dt className="text-sm text-ink-muted">Diubah oleh</dt>
              <dd className="mt-1 text-sm text-ink">{data.updatedBy?.displayName ?? "Sistem"}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <HistoryPanel entity="tax_rule" entityId={data.id} />
    </div>
  );
}
