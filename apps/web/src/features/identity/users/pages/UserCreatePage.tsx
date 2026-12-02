import { useNavigate } from "react-router-dom";

import { useAccessGroupOptions } from "@/features/identity/accessGroups/hooks/useAccessGroups";
import { PATHS } from "@/paths";
import { useAuth } from "@/shared/auth/AuthProvider";
import { PageError } from "@/shared/components/PageError";
import { PageLoading } from "@/shared/components/PageLoading";
import { PageHeader } from "@/shared/components/PageHeader";
import { flash } from "@/shared/list/flashState";

import { UserForm } from "../components/UserForm";
import { useCreateUser } from "../hooks/useUsers";
import { defaultCreateUserFormValues } from "../schemas/userFormSchema";

/**
 * UserCreatePage creates an account with its password and initial groups. The
 * group list needs `identity.group.read`; a holder of only `identity.user.write`
 * can still create a user without groups.
 */
export function UserCreatePage() {
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const canReadGroups = hasPermission("identity.group.read");
  const groups = useAccessGroupOptions(canReadGroups);
  const createUser = useCreateUser();

  if (canReadGroups && groups.isLoading) {
    return (
    <PageLoading
      title="Pengguna baru"
      back={{ to: PATHS.identity.users.list, label: "Pengguna" }}
      label="Memuat grup akses…"
    />
  );
  }

  if (canReadGroups && groups.isError) {
    return (
      <PageError
        title="Pengguna baru"
        back={{ to: PATHS.identity.users.list, label: "Pengguna" }}
        error={groups.error}
        onRetry={() => void groups.refetch()}
      />
    );
  }

  return (
    <div>
      <PageHeader
        back={{ to: PATHS.identity.users.list, label: "Pengguna" }}
        title="Pengguna baru"
        description="Buat akun untuk petugas apotek dan pilih grup aksesnya."
      />
      <UserForm
        cancelTo={PATHS.identity.users.list}
        mode="create"
        groups={groups.data ?? []}
        defaultValues={defaultCreateUserFormValues}
        onSubmit={async (values) => {
          if (values.mode !== "create") {
            return;
          }
          const user = await createUser.mutateAsync({
            username: values.username,
            displayName: values.displayName,
            password: values.password,
            groupIds: values.groupIds,
          });
          navigate(PATHS.identity.users.list, flash(`Pengguna "${user.displayName}" disimpan.`));
        }}
      />
    </div>
  );
}
