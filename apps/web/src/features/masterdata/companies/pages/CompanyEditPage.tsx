import { useNavigate, useParams } from "react-router-dom";

import { PATHS } from "@/paths";
import { PageError } from "@/shared/components/PageError";
import { PageLoading } from "@/shared/components/PageLoading";
import { PageHeader } from "@/shared/components/PageHeader";
import { RecordMeta } from "@/shared/components/RecordMeta";
import { flash } from "@/shared/list/flashState";
import { messageForCode } from "@/shared/errorMessages";
import { HistoryPanel } from "@/shared/history/HistoryPanel";

import { CompanyForm } from "../components/CompanyForm";
import { useCompany, useUpdateCompany } from "../hooks/useCompany";
import type { CompanyFormValues } from "../schemas/companyFormSchema";

/** CompanyEditPage edits the pharmacy's identity; it cannot create a branch. */
export function CompanyEditPage() {
  const { companyId = "" } = useParams<{ companyId: string }>();
  const navigate = useNavigate();
  const query = useCompany(companyId);
  const updateCompany = useUpdateCompany(companyId);

  if (!companyId) {
    return (
      <PageError
        title="Ubah data apotek"
        back={{ to: PATHS.masterdata.companies.list, label: "Data apotek" }}
        message={messageForCode("COMPANY_NOT_FOUND")}
      />
    );
  }
  if (query.isLoading) {
    return (
    <PageLoading
      title="Ubah data apotek"
      back={{ to: PATHS.masterdata.companies.list, label: "Data apotek" }}
      label="Memuat data apotek…"
    />
  );
  }
  if (query.isError) {
    return (
      <PageError
        title="Ubah data apotek"
        back={{ to: PATHS.masterdata.companies.list, label: "Data apotek" }}
        error={query.error}
        onRetry={() => void query.refetch()}
      />
    );
  }
  const data = query.data;
  if (!data) {
    return (
    <PageLoading
      title="Ubah data apotek"
      back={{ to: PATHS.masterdata.companies.list, label: "Data apotek" }}
      label="Memuat data apotek…"
    />
  );
  }

  const defaultValues: CompanyFormValues = {
    name: data.name,
    licenceNumber: data.licenceNumber ?? "",
    pharmacistInCharge: data.pharmacistInCharge ?? "",
    pharmacistSipaNumber: data.pharmacistSipaNumber ?? "",
    pharmacistStraNumber: data.pharmacistStraNumber ?? "",
    address: data.address ?? "",
    phone: data.phone ?? "",
    email: data.email ?? "",
    isActive: data.isActive,
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Ubah ${data.name}`}
        back={{ to: PATHS.masterdata.companies.detail(data.id), label: "Data apotek" }}
        meta={
          <RecordMeta
            createdAt={data.createdAt}
            updatedAt={data.updatedAt}
            createdBy={data.createdBy}
            updatedBy={data.updatedBy}
          />
        }
      />
      <CompanyForm
        cancelTo={PATHS.masterdata.companies.detail(data.id)}
        defaultValues={defaultValues}
        onSubmit={async (values) => {
          const company = await updateCompany.mutateAsync(values);
          navigate(PATHS.masterdata.companies.detail(company.id), flash("Data apotek disimpan."));
        }}
      />
      <HistoryPanel entity="company" entityId={data.id} />
    </div>
  );
}
