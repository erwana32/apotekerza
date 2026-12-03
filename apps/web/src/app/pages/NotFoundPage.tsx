import { SearchX } from "lucide-react";
import { Link } from "react-router-dom";

import { PATHS } from "@/paths";
import { PageHeader } from "@/shared/components/PageHeader";
import { Button } from "@/shared/ui/Button";
import { Card } from "@/shared/ui/Card";
import { EmptyState } from "@/shared/ui/Spinner";

/** NotFoundPage handles an unknown URL for a signed-in user. */
export function NotFoundPage() {
  return (
    <div>
      <PageHeader title="Halaman tidak ditemukan" />
      <Card>
        <EmptyState
          icon={SearchX}
          hint="Alamatnya mungkin salah atau halamannya sudah dipindah. Pilih menu di samping, atau kembali ke Dashboard."
          action={
            <Button asChild variant="secondary">
              <Link to={PATHS.home}>Kembali ke Ringkasan</Link>
            </Button>
          }
        >
          Alamat yang Anda buka tidak ada.
        </EmptyState>
      </Card>
    </div>
  );
}
