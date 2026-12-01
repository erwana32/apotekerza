import { Link } from "react-router-dom";

import { PATHS } from "@/paths";
import { PageHeader } from "@/shared/components/PageHeader";
import { Card, CardContent } from "@/shared/ui/Card";

/** NotFoundPage handles an unknown URL for a signed-in user. */
export function NotFoundPage() {
  return (
    <div>
      <PageHeader title="Halaman tidak ditemukan" />
      <Card>
        <CardContent>
          <p className="text-sm text-ink">Alamat yang Anda buka tidak ada.</p>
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
