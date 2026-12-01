import { PageHeader } from "@/shared/components/PageHeader";

import { ChangeOwnPasswordForm } from "../components/ChangeOwnPasswordForm";
import { useChangeOwnPassword } from "../hooks/useChangeOwnPassword";

/**
 * ChangeOwnPasswordPage is the signed-in user's own password change, reached
 * from the user area in the shell. It needs `identity.session.write`, the same
 * permission ChangeOwnPassword declares.
 */
export function ChangeOwnPasswordPage() {
  const changePassword = useChangeOwnPassword();

  return (
    <div>
      <PageHeader
        title="Ubah Kata Sandi"
        description="Ganti kata sandi akun Anda sendiri."
      />
      <ChangeOwnPasswordForm
        onSubmit={async (values) => {
          await changePassword.mutateAsync({
            currentPassword: values.currentPassword,
            newPassword: values.newPassword,
          });
        }}
      />
    </div>
  );
}
