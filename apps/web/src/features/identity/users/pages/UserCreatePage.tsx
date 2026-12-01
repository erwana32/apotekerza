import { useNavigate } from "react-router-dom";

import { useAccessGroupOptions } from "@/features/identity/accessGroups/hooks/useAccessGroups";
import { PATHS } from "@/paths";
import { useAuth } from "@/shared/auth/AuthProvider";
import { PageHeader } from "@/shared/components/PageHeader";
import { messageForError } from "@/shared/errorMessages";
import { Alert } from "@/shared/ui/Alert";
import { Spinner } from "@/shared/ui/Spinner";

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
    return <Spinner label="Memuat grup akses…" />;
  }

  if (canReadGroups && groups.isError) {
    return <Alert>{messageForError(groups.error)}</Alert>;
  }

  return (
    <div>
      <PageHeader
        title="Pengguna Baru"
        description="Buat akun untuk petugas apotek dan pilih grup aksesnya."
      />
      <UserForm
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
          navigate(PATHS.identity.users.detail(user.id));
        }}
      />
    </div>
  );
}
