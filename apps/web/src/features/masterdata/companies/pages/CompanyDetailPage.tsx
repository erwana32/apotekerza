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
import { DataItem, DataList } from "@/shared/ui/DataList";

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
          <DataList>
            <DataItem label="Nama apotek">{data.name}</DataItem>
            <DataItem label="SIA">{data.licenceNumber ?? EMPTY_PLACEHOLDER}</DataItem>
            <DataItem label="APJ">{data.pharmacistInCharge ?? EMPTY_PLACEHOLDER}</DataItem>
            <DataItem label="SIPA APJ">{data.pharmacistSipaNumber ?? EMPTY_PLACEHOLDER}</DataItem>
            <DataItem label="STRA APJ">{data.pharmacistStraNumber ?? EMPTY_PLACEHOLDER}</DataItem>
            <DataItem label="Alamat">{data.address ?? EMPTY_PLACEHOLDER}</DataItem>
            <DataItem label="Telepon">{data.phone ?? EMPTY_PLACEHOLDER}</DataItem>
            <DataItem label="Email">{data.email ?? EMPTY_PLACEHOLDER}</DataItem>
            <DataItem label="Status"><Badge tone={data.isActive ? "success" : "neutral"}>
                  {data.isActive ? "Aktif" : "Nonaktif"}
                </Badge></DataItem>
          </DataList>
        </CardContent>
      </Card>

      <HistoryPanel entity="company" entityId={data.id} />
    </div>
  );
}
