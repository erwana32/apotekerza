import { useNavigate } from "react-router-dom";

import { PATHS } from "@/paths";
import { PageHeader } from "@/shared/components/PageHeader";
import { messageForError } from "@/shared/errorMessages";
import { flash } from "@/shared/list/flashState";
import { Alert } from "@/shared/ui/Alert";
import { Spinner } from "@/shared/ui/Spinner";

import { AccessGroupForm } from "../components/AccessGroupForm";
import { useCreateAccessGroup } from "../hooks/useAccessGroups";
import { usePermissions } from "../hooks/usePermissions";

/** AccessGroupCreatePage creates a group with its initial permission set. */
export function AccessGroupCreatePage() {
  const navigate = useNavigate();
  const permissions = usePermissions();
  const createGroup = useCreateAccessGroup();

  if (permissions.isLoading) {
    return <Spinner label="Memuat daftar izin…" />;
  }

  if (permissions.isError) {
    return <Alert>{messageForError(permissions.error)}</Alert>;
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
