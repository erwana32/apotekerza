import { Navigate } from "react-router-dom";

import { PageError } from "@/shared/components/PageError";
import { PageLoading } from "@/shared/components/PageLoading";
import { messageForCode } from "@/shared/errorMessages";
import { PATHS } from "@/paths";
import { useAuth } from "@/shared/auth/AuthProvider";

/**
 * CompanyRedirectPage is the sidebar entry for "Perusahaan / Apotek". There is
 * no company list endpoint in version 1, so the menu route opens the detail of
 * the company from the signed-in user's session.
 */
export function CompanyRedirectPage() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
    <PageLoading
      title="Data apotek"
      label="Memuat data apotek…"
    />
  );
  }
  if (!user) {
    return (
      <PageError
        title="Data apotek"
        message={messageForCode("COMPANY_NOT_FOUND")}
      />
    );
  }
  return <Navigate to={PATHS.masterdata.companies.detail(user.companyId)} replace />;
}
