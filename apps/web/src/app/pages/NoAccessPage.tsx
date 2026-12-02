import { ShieldX } from "lucide-react";
import { Link } from "react-router-dom";

import { PATHS } from "@/paths";
import { PageHeader } from "@/shared/components/PageHeader";
import { Button } from "@/shared/ui/Button";
import { Card } from "@/shared/ui/Card";
import { EmptyState } from "@/shared/ui/Spinner";

/** NoAccessPage is shown when a signed-in user opens a screen they have no permission for. */
export function NoAccessPage() {
  return (
    <div>
      <PageHeader title="Tidak punya akses" />
      <Card>
        <EmptyState
          icon={ShieldX}
          hint="Hubungi Administrator bila Anda memerlukan akses ke halaman ini."
          action={
            <Button asChild variant="secondary">
              <Link to={PATHS.home}>Kembali ke Dashboard</Link>
            </Button>
          }
        >
          Anda tidak memiliki izin untuk membuka halaman ini.
        </EmptyState>
      </Card>
    </div>
  );
}
