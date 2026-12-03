import { PageHeader } from "@/shared/components/PageHeader";
import { useAuth } from "@/shared/auth/AuthProvider";
import { Card, CardContent } from "@/shared/ui/Card";

/**
 * DashboardPage is the landing screen after sign-in. It needs no particular
 * permission, only a session. Navigation lives in the sidebar, not here: the
 * page has no shortcuts, because Dashboard is a menu group that will hold more
 * screens. It shows no figures and no placeholder cards; the dashboard card
 * blocks (`shared/dashboard`) are used when real figures exist.
 */
export function DashboardPage() {
  const { user } = useAuth();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ringkasan"
        description={`Selamat datang, ${user?.displayName ?? "Pengguna"}.`}
      />
      <Card>
        <CardContent className="py-8 text-center text-sm text-ink-muted">
          Ringkasan penjualan, stok, dan keuangan tampil di sini setelah modulnya tersedia.
        </CardContent>
      </Card>
    </div>
  );
}
