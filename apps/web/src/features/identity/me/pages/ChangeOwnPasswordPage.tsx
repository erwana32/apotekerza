import { PATHS } from "@/paths";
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
        title="Ubah kata sandi"
        back={{ to: PATHS.home, label: "Ringkasan" }}
        description="Untuk akun Anda sendiri."
      />
      <ChangeOwnPasswordForm
        cancelTo={PATHS.home}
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
