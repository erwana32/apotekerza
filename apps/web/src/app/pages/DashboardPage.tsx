import { PageHeader } from "@/shared/components/PageHeader";
import { useAuth } from "@/shared/auth/AuthProvider";
import { Card, CardContent } from "@/shared/ui/Card";

/**
 * DashboardPage is the landing screen after sign-in. It needs no particular
 * permission, only a session, and points the user at the menu.
 */
export function DashboardPage() {
  const { user } = useAuth();
  return (
    <div>
      <PageHeader
        title="Dashboard"
        description={`Selamat datang, ${user?.displayName ?? "Pengguna"}.`}
      />
      <Card>
        <CardContent>
          <p className="text-sm text-ink-muted">Pilih menu di samping untuk mulai bekerja.</p>
        </CardContent>
      </Card>
    </div>
  );
}
