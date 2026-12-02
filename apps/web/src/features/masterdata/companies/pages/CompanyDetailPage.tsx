import { Link, useParams } from "react-router-dom";

import { PATHS } from "@/paths";
import { PermissionGate } from "@/shared/auth/PermissionGate";
import { PageHeader } from "@/shared/components/PageHeader";
import { messageForError } from "@/shared/errorMessages";
import { EMPTY_PLACEHOLDER, formatDateTime } from "@/shared/format";
import { HistoryPanel } from "@/shared/history/HistoryPanel";
import { Alert } from "@/shared/ui/Alert";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/Card";
import { Spinner } from "@/shared/ui/Spinner";

import { useCompany } from "../hooks/useCompany";

/** CompanyDetailPage shows the one pharmacy (version 1) and its history. */
export function CompanyDetailPage() {
  const { companyId = "" } = useParams<{ companyId: string }>();
  const query = useCompany(companyId);

  if (!companyId) {
    return <Alert>Data apotek tidak ditemukan.</Alert>;
  }
  if (query.isLoading) {
    return <Spinner label="Memuat data apotek…" />;
  }
  if (query.isError) {
    return <Alert>{messageForError(query.error)}</Alert>;
  }
  const data = query.data;
  if (!data) {
    return <Spinner label="Memuat data apotek…" />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={data.name}
        description="Identitas apotek yang tercetak pada dokumen. Percabangan (cabang) tidak dikelola di layar ini."
        actions={
          <PermissionGate permission="masterdata.company.write">
            <Button asChild>
              <Link to={PATHS.masterdata.companies.edit(data.id)}>Ubah</Link>
            </Button>
          </PermissionGate>
        }
      />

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

      <HistoryPanel entity="company" entityId={data.id} />
    </div>
  );
}
