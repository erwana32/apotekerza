import { useNavigate, useParams } from "react-router-dom";

import { useAccessGroupOptions } from "@/features/identity/accessGroups/hooks/useAccessGroups";
import { groupNameMap } from "@/features/identity/users/groupLabel";
import { PATHS } from "@/paths";
import { useAuth } from "@/shared/auth/AuthProvider";
import { PageHeader } from "@/shared/components/PageHeader";
import { messageForError } from "@/shared/errorMessages";
import { flash } from "@/shared/list/flashState";
import { HistoryPanel } from "@/shared/history/HistoryPanel";
import { Alert } from "@/shared/ui/Alert";
import { Spinner } from "@/shared/ui/Spinner";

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
    return <Alert>Pengguna tidak ditemukan.</Alert>;
  }

  if (user.isLoading || (canReadGroups && groups.isLoading)) {
    return <Spinner label="Memuat pengguna…" />;
  }

  if (user.isError) {
    return <Alert>{messageForError(user.error)}</Alert>;
  }

  if (canReadGroups && groups.isError) {
    return <Alert>{messageForError(groups.error)}</Alert>;
  }

  const data = user.data;
  if (!data) {
    return <Spinner label="Memuat pengguna…" />;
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
