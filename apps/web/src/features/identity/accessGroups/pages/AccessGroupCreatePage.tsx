import { useNavigate } from "react-router-dom";

import { PATHS } from "@/paths";
import { PageError } from "@/shared/components/PageError";
import { PageLoading } from "@/shared/components/PageLoading";
import { PageHeader } from "@/shared/components/PageHeader";
import { flash } from "@/shared/list/flashState";

import { AccessGroupForm } from "../components/AccessGroupForm";
import { useCreateAccessGroup } from "../hooks/useAccessGroups";
import { usePermissions } from "../hooks/usePermissions";

/** AccessGroupCreatePage creates a group with its initial permission set. */
export function AccessGroupCreatePage() {
  const navigate = useNavigate();
  const permissions = usePermissions();
  const createGroup = useCreateAccessGroup();

  if (permissions.isLoading) {
    return (
    <PageLoading
      title="Grup akses baru"
      back={{ to: PATHS.identity.accessGroups.list, label: "Grup akses" }}
      label="Memuat daftar izin…"
    />
  );
  }

  if (permissions.isError) {
    return (
      <PageError
        title="Grup akses baru"
        back={{ to: PATHS.identity.accessGroups.list, label: "Grup akses" }}
        error={permissions.error}
        onRetry={() => void permissions.refetch()}
      />
    );
  }

  return (
    <div>
      <PageHeader
        back={{ to: PATHS.identity.accessGroups.list, label: "Grup akses" }}
        title="Grup akses baru"
        description="Beri nama grup dan centang izin yang boleh dipakai penggunanya."
      />
      <AccessGroupForm
        cancelTo={PATHS.identity.accessGroups.list}
        mode="create"
        permissions={permissions.data ?? []}
        onSubmit={async (values) => {
          const group = await createGroup.mutateAsync({
            name: values.name,
            permissions: values.permissions,
          });
          navigate(PATHS.identity.accessGroups.list, flash(`Grup akses "${group.name}" disimpan.`));
        }}
      />
    </div>
  );
}
