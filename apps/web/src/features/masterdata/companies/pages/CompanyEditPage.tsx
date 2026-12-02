import { useNavigate, useParams } from "react-router-dom";

import { PATHS } from "@/paths";
import { PageHeader } from "@/shared/components/PageHeader";
import { messageForError } from "@/shared/errorMessages";
import { HistoryPanel } from "@/shared/history/HistoryPanel";
import { Alert } from "@/shared/ui/Alert";
import { Spinner } from "@/shared/ui/Spinner";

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
        back={{ to: PATHS.masterdata.companies.detail(data.id), label: data.name }}
      />
      <CompanyForm
        cancelTo={PATHS.masterdata.companies.detail(data.id)}
        defaultValues={defaultValues}
        onSubmit={async (values) => {
          const company = await updateCompany.mutateAsync(values);
          navigate(PATHS.masterdata.companies.detail(company.id));
        }}
      />
      <HistoryPanel entity="company" entityId={data.id} />
    </div>
  );
}
