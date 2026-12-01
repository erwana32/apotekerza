import { useNavigate, useParams } from "react-router-dom";

import { PATHS } from "@/paths";
import { PageHeader } from "@/shared/components/PageHeader";
import { messageForError } from "@/shared/errorMessages";
import { HistoryPanel } from "@/shared/history/HistoryPanel";
import { Alert } from "@/shared/ui/Alert";
import { Spinner } from "@/shared/ui/Spinner";

import { AccessGroupForm } from "../components/AccessGroupForm";
import {
  useAccessGroup,
  useUpdateAccessGroup,
} from "../hooks/useAccessGroups";
import { usePermissions } from "../hooks/usePermissions";

/**
 * AccessGroupEditPage edits a non-built-in group. The built-in Administrator
 * group is shown read-only: it must always hold every permission.
 */
export function AccessGroupEditPage() {
  const { accessGroupId = "" } = useParams<{ accessGroupId: string }>();
  const navigate = useNavigate();
  const group = useAccessGroup(accessGroupId);
  const permissions = usePermissions();
  const updateGroup = useUpdateAccessGroup(accessGroupId);

  if (!accessGroupId) {
    return <Alert>Grup akses tidak ditemukan.</Alert>;
  }

  if (group.isLoading || permissions.isLoading) {
    return <Spinner label="Memuat grup akses…" />;
  }

  if (group.isError) {
    return <Alert>{messageForError(group.error)}</Alert>;
  }

  if (permissions.isError) {
    return <Alert>{messageForError(permissions.error)}</Alert>;
  }

  const data = group.data;
  if (!data) {
    return <Spinner label="Memuat grup akses…" />;
  }
  const defaultValues = {
    name: data.name,
    isActive: data.isActive,
    permissions: data.permissions,
  };

  if (data.isBuiltin) {
    return (
      <div>
        <PageHeader title={data.name} description="Grup bawaan Administrator." />
        <AccessGroupForm
          mode="edit"
          readOnly
          permissions={permissions.data ?? []}
          defaultValues={defaultValues}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Ubah ${data.name}`}
        description="Ubah nama, status, dan izin grup."
      />
      <AccessGroupForm
        mode="edit"
        permissions={permissions.data ?? []}
        defaultValues={defaultValues}
        onSubmit={async (values) => {
          const updated = await updateGroup.mutateAsync({
            name: values.name,
            isActive: values.isActive,
            permissions: values.permissions,
          });
          navigate(PATHS.identity.accessGroups.detail(updated.id));
        }}
      />
      <HistoryPanel entity="access_group" entityId={data.id} />
    </div>
  );
}
