import { useParams } from "react-router-dom";

import { PATHS } from "@/paths";
import { PermissionGate } from "@/shared/auth/PermissionGate";
import { EditAction } from "@/shared/components/EditAction";
import { PageError } from "@/shared/components/PageError";
import { PageLoading } from "@/shared/components/PageLoading";
import { PageHeader } from "@/shared/components/PageHeader";
import { RecordMeta } from "@/shared/components/RecordMeta";
import { messageForCode } from "@/shared/errorMessages";
import { HistoryPanel } from "@/shared/history/HistoryPanel";

import { AccessGroupForm } from "../components/AccessGroupForm";
import { useAccessGroup } from "../hooks/useAccessGroups";
import { usePermissions } from "../hooks/usePermissions";

/**
 * AccessGroupDetailPage is the read-only form view of an access group. The
 * built-in Administrator group shows its permissions and the high-privilege
 * warnings without any editable checkbox.
 */
export function AccessGroupDetailPage() {
  const { accessGroupId = "" } = useParams<{ accessGroupId: string }>();
  const group = useAccessGroup(accessGroupId);
  const permissions = usePermissions();

  if (!accessGroupId) {
    return (
      <PageError
        title="Grup akses"
        back={{ to: PATHS.identity.accessGroups.list, label: "Grup akses" }}
        message={messageForCode("ACCESS_GROUP_NOT_FOUND")}
      />
    );
  }

  if (group.isLoading || permissions.isLoading) {
    return (
    <PageLoading
      title="Grup akses"
      back={{ to: PATHS.identity.accessGroups.list, label: "Grup akses" }}
      label="Memuat grup akses…"
    />
  );
  }

  if (group.isError) {
    return (
      <PageError
        title="Grup akses"
        back={{ to: PATHS.identity.accessGroups.list, label: "Grup akses" }}
        error={group.error}
        onRetry={() => void group.refetch()}
      />
    );
  }

  if (permissions.isError) {
    return (
      <PageError
        title="Grup akses"
        back={{ to: PATHS.identity.accessGroups.list, label: "Grup akses" }}
        error={permissions.error}
        onRetry={() => void permissions.refetch()}
      />
    );
  }

  const data = group.data;
  if (!data) {
    return (
    <PageLoading
      title="Grup akses"
      back={{ to: PATHS.identity.accessGroups.list, label: "Grup akses" }}
      label="Memuat grup akses…"
    />
  );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ to: PATHS.identity.accessGroups.list, label: "Grup akses" }}
        title={data.name}
        description={data.isBuiltin ? "Grup bawaan Administrator." : "Detail grup akses."}
        actions={
          data.isBuiltin ? undefined : (
            <PermissionGate permission="identity.group.write">
              <EditAction to={PATHS.identity.accessGroups.edit(data.id)} />
            </PermissionGate>
          )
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

      <AccessGroupForm
        mode="edit"
        readOnly
        showBuiltinNotice={data.isBuiltin}
        permissions={permissions.data ?? []}
        defaultValues={{
          name: data.name,
          isActive: data.isActive,
          permissions: data.permissions,
        }}
      />
      <HistoryPanel entity="access_group" entityId={data.id} />
    </div>
  );
}
