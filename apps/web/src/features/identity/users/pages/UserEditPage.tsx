import { useNavigate, useParams } from "react-router-dom";

import { useAccessGroupOptions } from "@/features/identity/accessGroups/hooks/useAccessGroups";
import { groupNameMap } from "@/features/identity/users/groupLabel";
import { PATHS } from "@/paths";
import { useAuth } from "@/shared/auth/AuthProvider";
import { PageError } from "@/shared/components/PageError";
import { PageLoading } from "@/shared/components/PageLoading";
import { PageHeader } from "@/shared/components/PageHeader";
import { RecordMeta } from "@/shared/components/RecordMeta";
import { messageForCode } from "@/shared/errorMessages";
import { flash } from "@/shared/list/flashState";
import { HistoryPanel } from "@/shared/history/HistoryPanel";

import { UserForm } from "../components/UserForm";
import { useUpdateUser, useUser } from "../hooks/useUsers";
import type { UserFormValues } from "../schemas/userFormSchema";

/**
 * UserEditPage edits the display name, the active flag, and the groups. The
 * username is fixed and there is no password field: a password is replaced with
 * "Atur ulang kata sandi" on the detail page, which also ends the user's
 * sessions.
 */
export function UserEditPage() {
  const { userId = "" } = useParams<{ userId: string }>();
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const canReadGroups = hasPermission("identity.group.read");
  const user = useUser(userId);
  const groups = useAccessGroupOptions(canReadGroups);
  const updateUser = useUpdateUser(userId);

  if (!userId) {
    return (
      <PageError
        title="Ubah pengguna"
        back={{ to: PATHS.identity.users.list, label: "Pengguna" }}
        message={messageForCode("USER_NOT_FOUND")}
      />
    );
  }

  if (user.isLoading || (canReadGroups && groups.isLoading)) {
    return (
    <PageLoading
      title="Ubah pengguna"
      back={{ to: PATHS.identity.users.list, label: "Pengguna" }}
      label="Memuat pengguna…"
    />
  );
  }

  if (user.isError) {
    return (
      <PageError
        title="Ubah pengguna"
        back={{ to: PATHS.identity.users.list, label: "Pengguna" }}
        error={user.error}
        onRetry={() => void user.refetch()}
      />
    );
  }

  if (canReadGroups && groups.isError) {
    return (
      <PageError
        title="Ubah pengguna"
        back={{ to: PATHS.identity.users.list, label: "Pengguna" }}
        error={groups.error}
        onRetry={() => void groups.refetch()}
      />
    );
  }

  const data = user.data;
  if (!data) {
    return (
    <PageLoading
      title="Ubah pengguna"
      back={{ to: PATHS.identity.users.list, label: "Pengguna" }}
      label="Memuat pengguna…"
    />
  );
  }

  const defaultValues: UserFormValues = {
    username: data.username,
    displayName: data.displayName,
    password: "",
    confirmPassword: "",
    isActive: data.isActive,
    groupIds: data.groupIds,
  };
  const names = groupNameMap(groups.data ?? []);

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ to: PATHS.identity.users.list, label: "Pengguna" }}
        title={`Ubah ${data.username}`}
        description="Ubah nama tampilan, status, dan grup. Kata sandi diatur dari halaman detail pengguna."
        meta={
          <RecordMeta
            createdAt={data.createdAt}
            updatedAt={data.updatedAt}
            createdBy={data.createdBy}
            updatedBy={data.updatedBy}
          />
        }
      />
      <UserForm
        cancelTo={PATHS.identity.users.list}
        mode="edit"
        groups={groups.data ?? []}
        defaultValues={defaultValues}
        onSubmit={async (values) => {
          if (values.mode !== "edit") {
            return;
          }
          const updated = await updateUser.mutateAsync({
            displayName: values.displayName,
            isActive: values.isActive,
            groupIds: values.groupIds,
          });
          navigate(PATHS.identity.users.list, flash(`Perubahan pengguna "${updated.displayName}" disimpan.`));
        }}
      />
      <HistoryPanel entity="user" entityId={data.id} groupNames={names} />
    </div>
  );
}
