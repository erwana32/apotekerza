import { Link } from "react-router-dom";

import { PATHS } from "@/paths";
import { PageHeader } from "@/shared/components/PageHeader";
import { Card, CardContent } from "@/shared/ui/Card";

/**
 * NoAccessPage is the guard's fallback when a signed-in user lacks a screen's
 * permission. It replaces the screen with a clear explanation instead of a
 * blank page or an error toast.
 */
export function NoAccessPage() {
  return (
    <div>
      <PageHeader title="Tidak punya akses" />
      <Card>
        <CardContent>
          <p className="text-sm text-ink">
            Anda tidak memiliki izin untuk membuka halaman ini. Hubungi Administrator jika Anda
            memerlukan akses.
          </p>
          <Link
            className="mt-4 inline-block text-sm font-medium text-brand-blue-dark underline-offset-4 hover:underline"
            to={PATHS.home}
          >
            Kembali ke Dashboard
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
