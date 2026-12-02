import { useParams } from "react-router-dom";

import { PATHS } from "@/paths";
import { PermissionGate } from "@/shared/auth/PermissionGate";
import { EditAction } from "@/shared/components/EditAction";
import { PageError } from "@/shared/components/PageError";
import { PageLoading } from "@/shared/components/PageLoading";
import { PageHeader } from "@/shared/components/PageHeader";
import { FlashNotice } from "@/shared/list/FlashNotice";
import { RecordMeta } from "@/shared/components/RecordMeta";
import { messageForCode } from "@/shared/errorMessages";
import { EMPTY_PLACEHOLDER } from "@/shared/format";
import { HistoryPanel } from "@/shared/history/HistoryPanel";
import { Badge } from "@/shared/ui/Badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/Card";

import { useCompany } from "../hooks/useCompany";

/** CompanyDetailPage shows the one pharmacy (version 1) and its history. */
export function CompanyDetailPage() {
  const { companyId = "" } = useParams<{ companyId: string }>();
  const query = useCompany(companyId);

  if (!companyId) {
    return (
      <PageError
        title="Data apotek"
        message={messageForCode("COMPANY_NOT_FOUND")}
      />
    );
  }
  if (query.isLoading) {
    return (
    <PageLoading
      title="Data apotek"
      label="Memuat data apotek…"
    />
  );
  }
  if (query.isError) {
    return (
      <PageError
        title="Data apotek"
        error={query.error}
        onRetry={() => void query.refetch()}
      />
    );
  }
  const data = query.data;
  if (!data) {
    return (
    <PageLoading
      title="Data apotek"
      label="Memuat data apotek…"
    />
  );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={data.name}
        description="Identitas apotek yang tercetak pada dokumen. Cabang belum dikelola di layar ini."
        actions={
          <PermissionGate permission="masterdata.company.write">
            <EditAction to={PATHS.masterdata.companies.edit(data.id)} />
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

      <FlashNotice />

      <Card>
        <CardHeader>
          <CardTitle>Data perusahaan / apotek</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-sm text-ink-muted">Nama apotek</dt>
              <dd className="mt-1 text-sm text-ink">{data.name}</dd>
            </div>
            <div>
              <dt className="text-sm text-ink-muted">SIA</dt>
              <dd className="mt-1 text-sm text-ink">{data.licenceNumber ?? EMPTY_PLACEHOLDER}</dd>
            </div>
            <div>
              <dt className="text-sm text-ink-muted">APJ</dt>
              <dd className="mt-1 text-sm text-ink">
                {data.pharmacistInCharge ?? EMPTY_PLACEHOLDER}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-ink-muted">SIPA APJ</dt>
              <dd className="mt-1 text-sm text-ink">
                {data.pharmacistSipaNumber ?? EMPTY_PLACEHOLDER}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-ink-muted">STRA APJ</dt>
              <dd className="mt-1 text-sm text-ink">
                {data.pharmacistStraNumber ?? EMPTY_PLACEHOLDER}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-ink-muted">Alamat</dt>
              <dd className="mt-1 text-sm text-ink">{data.address ?? EMPTY_PLACEHOLDER}</dd>
            </div>
            <div>
              <dt className="text-sm text-ink-muted">Telepon</dt>
              <dd className="mt-1 text-sm text-ink">{data.phone ?? EMPTY_PLACEHOLDER}</dd>
            </div>
            <div>
              <dt className="text-sm text-ink-muted">Email</dt>
              <dd className="mt-1 text-sm text-ink">{data.email ?? EMPTY_PLACEHOLDER}</dd>
            </div>
            <div>
              <dt className="text-sm text-ink-muted">Status</dt>
              <dd className="mt-1">
                <Badge tone={data.isActive ? "success" : "neutral"}>
                  {data.isActive ? "Aktif" : "Nonaktif"}
                </Badge>
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <HistoryPanel entity="company" entityId={data.id} />
    </div>
  );
}
