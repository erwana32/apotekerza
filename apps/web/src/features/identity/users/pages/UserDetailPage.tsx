import { useState } from "react";
import { Link, useParams } from "react-router-dom";

import { useAccessGroupOptions } from "@/features/identity/accessGroups/hooks/useAccessGroups";
import { groupLabel, groupNameMap } from "@/features/identity/users/groupLabel";
import { PATHS } from "@/paths";
import { useAuth } from "@/shared/auth/AuthProvider";
import { PermissionGate } from "@/shared/auth/PermissionGate";
import { PageHeader } from "@/shared/components/PageHeader";
import { messageForError } from "@/shared/errorMessages";
import { formatDateTime } from "@/shared/format";
import { HistoryPanel } from "@/shared/history/HistoryPanel";
import { Alert } from "@/shared/ui/Alert";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/Card";
import { Spinner } from "@/shared/ui/Spinner";

import { ResetUserPasswordDialog } from "../components/ResetUserPasswordDialog";
import { useResetUserPassword, useUser } from "../hooks/useUsers";

/**
 * UserDetailPage is the read-only view of an account: identity, status, groups,
 * its history, and the two Administrator actions (edit, reset the password).
 * There is no delete anywhere: a user is deactivated on the edit form.
 */
export function UserDetailPage() {
  const { userId = "" } = useParams<{ userId: string }>();
  const { hasPermission, user: signedInUser } = useAuth();
  const canReadGroups = hasPermission("identity.group.read");
  const user = useUser(userId);
  const groups = useAccessGroupOptions(canReadGroups);
  const resetPassword = useResetUserPassword(userId);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [resetDone, setResetDone] = useState(false);

  if (!userId) {
    return <Alert>Pengguna tidak ditemukan.</Alert>;
  }

  if (user.isLoading) {
    return <Spinner label="Memuat pengguna…" />;
  }

  if (user.isError) {
    return <Alert>{messageForError(user.error)}</Alert>;
  }

  const data = user.data;
  if (!data) {
    return <Spinner label="Memuat pengguna…" />;
  }

  const names = groupNameMap(groups.data ?? []);

  return (
    <div className="space-y-6">
      <PageHeader
        title={data.displayName}
        description={`Akun ${data.username}`}
        actions={
          <PermissionGate permission="identity.user.write">
            <Button variant="secondary" onClick={() => setDialogOpen(true)}>
              Atur ulang kata sandi
            </Button>
            <Button asChild>
              <Link to={PATHS.identity.users.edit(data.id)}>Ubah</Link>
            </Button>
          </PermissionGate>
        }
      />

      {resetDone && (
        <Alert tone="info">
          Kata sandi berhasil diatur ulang. Semua sesi pengguna ini telah diakhiri.
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Data pengguna</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-sm text-ink-muted">Nama pengguna</dt>
              <dd className="mt-1 text-sm text-ink">{data.username}</dd>
            </div>
            <div>
              <dt className="text-sm text-ink-muted">Nama tampilan</dt>
              <dd className="mt-1 text-sm text-ink">{data.displayName}</dd>
            </div>
            <div>
              <dt className="text-sm text-ink-muted">Status</dt>
              <dd className="mt-1">
                <Badge tone={data.isActive ? "success" : "neutral"}>
                  {data.isActive ? "Aktif" : "Nonaktif"}
                </Badge>
              </dd>
            </div>
            <div>
              <dt className="text-sm text-ink-muted">Grup akses</dt>
              <dd className="mt-1 text-sm text-ink">{groupLabel(data.groupIds, names)}</dd>
            </div>
            <div>
              <dt className="text-sm text-ink-muted">Dibuat</dt>
              <dd className="mt-1 text-sm text-ink">{formatDateTime(data.createdAt)}</dd>
            </div>
            <div>
              <dt className="text-sm text-ink-muted">Diperbarui</dt>
              <dd className="mt-1 text-sm text-ink">{formatDateTime(data.updatedAt)}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <HistoryPanel entity="user" entityId={data.id} groupNames={names} />

      <ResetUserPasswordDialog
        open={dialogOpen}
        username={data.username}
        isSelf={signedInUser?.id === data.id}
        onClose={() => setDialogOpen(false)}
        onReset={async (newPassword) => {
          await resetPassword.mutateAsync(newPassword);
          setResetDone(true);
        }}
      />
    </div>
  );
}
