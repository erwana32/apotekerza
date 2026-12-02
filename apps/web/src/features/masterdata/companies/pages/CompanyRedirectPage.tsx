import { Navigate } from "react-router-dom";

import { PATHS } from "@/paths";
import { useAuth } from "@/shared/auth/AuthProvider";
import { Alert } from "@/shared/ui/Alert";
import { Spinner } from "@/shared/ui/Spinner";

/**
 * CompanyRedirectPage is the sidebar entry for "Perusahaan / Apotek". There is
 * no company list endpoint in version 1, so the menu route opens the detail of
 * the company from the signed-in user's session.
 */
export function CompanyRedirectPage() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return <Spinner label="Memuat data apotek…" />;
  }
  if (!user) {
    return <Alert>Data apotek tidak ditemukan.</Alert>;
  }
  return <Navigate to={PATHS.masterdata.companies.detail(user.companyId)} replace />;
}
