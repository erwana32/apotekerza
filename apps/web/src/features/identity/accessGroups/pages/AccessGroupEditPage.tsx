import { useNavigate, useParams } from "react-router-dom";

import { PATHS } from "@/paths";
import { PageError } from "@/shared/components/PageError";
import { PageLoading } from "@/shared/components/PageLoading";
import { PageHeader } from "@/shared/components/PageHeader";
import { RecordMeta } from "@/shared/components/RecordMeta";
import { messageForCode } from "@/shared/errorMessages";
import { flash } from "@/shared/list/flashState";
import { HistoryPanel } from "@/shared/history/HistoryPanel";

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
    return (
      <PageError
        title="Ubah grup akses"
        back={{ to: PATHS.identity.accessGroups.list, label: "Grup akses" }}
        message={messageForCode("ACCESS_GROUP_NOT_FOUND")}
      />
    );
  }

  if (group.isLoading || permissions.isLoading) {
    return (
    <PageLoading
      title="Ubah grup akses"
      back={{ to: PATHS.identity.accessGroups.list, label: "Grup akses" }}
      label="Memuat grup akses…"
    />
  );
  }

  if (group.isError) {
    return (
      <PageError
        title="Ubah grup akses"
        back={{ to: PATHS.identity.accessGroups.list, label: "Grup akses" }}
        error={group.error}
        onRetry={() => void group.refetch()}
      />
    );
  }

  if (permissions.isError) {
    return (
      <PageError
        title="Ubah grup akses"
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
      title="Ubah grup akses"
      back={{ to: PATHS.identity.accessGroups.list, label: "Grup akses" }}
      label="Memuat grup akses…"
    />
  );
  }
  const defaultValues = {
    name: data.name,
    isActive: data.isActive,
    permissions: data.permissions,
  };

  if (data.isBuiltin) {
    return (
      <div className="space-y-6">
        <PageHeader
          back={{ to: PATHS.identity.accessGroups.list, label: "Grup akses" }}
          title={data.name}
          description="Grup bawaan Administrator."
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
          permissions={permissions.data ?? []}
          defaultValues={defaultValues}
        />
        <HistoryPanel entity="access_group" entityId={data.id} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ to: PATHS.identity.accessGroups.list, label: "Grup akses" }}
        title={`Ubah ${data.name}`}
        description="Ubah nama, status, dan izin grup."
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
        cancelTo={PATHS.identity.accessGroups.list}
        permissions={permissions.data ?? []}
        defaultValues={defaultValues}
        onSubmit={async (values) => {
          const updated = await updateGroup.mutateAsync({
            name: values.name,
            isActive: values.isActive,
            permissions: values.permissions,
          });
          navigate(PATHS.identity.accessGroups.list, flash(`Perubahan grup akses "${updated.name}" disimpan.`));
        }}
      />
      <HistoryPanel entity="access_group" entityId={data.id} />
    </div>
  );
}
