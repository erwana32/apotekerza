import { useQuery } from "@tanstack/react-query";

import { api, unwrap } from "@/shared/apiClient";
import { appVersion } from "@/shared/appVersion";
import { DataItem, DataList } from "@/shared/ui/DataList";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Dialog } from "@/shared/ui/Dialog";

export type AboutDialogProps = {
  onClose: () => void;
  /** The web build's version; a test passes a release number. */
  webVersion?: string;
};

/**
 * AboutDialog shows the version of the web app and of the server, so a problem
 * report can name them (docs/conventions/versioning.md, section 3). A different
 * pair means the browser still runs an older build; it only says so and never
 * blocks. A "dev" web build (pnpm dev) is not compared.
 */
export function AboutDialog({ onClose, webVersion = appVersion }: AboutDialogProps) {
  const health = useQuery({
    queryKey: ["health"],
    queryFn: async () => unwrap(await api.GET("/api/v1/health")),
    staleTime: 0,
  });
  const serverVersion = health.data?.version;
  const differs = webVersion !== "dev" && serverVersion !== undefined && serverVersion !== webVersion;

  return (
    <Dialog open title="Tentang" onClose={onClose}>
      <div className="flex flex-col gap-4">
        <DataList>
          <DataItem label="Versi aplikasi">{webVersion}</DataItem>
          <DataItem label="Versi server">
            {serverVersion ?? (health.isError ? "Tidak dapat dibaca" : "Memuat…")}
          </DataItem>
        </DataList>
        {differs && <Alert tone="warning">Versi aplikasi dan server berbeda; muat ulang halaman</Alert>}
        <div className="flex justify-end">
          <Button variant="secondary" onClick={onClose}>
            Tutup
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
