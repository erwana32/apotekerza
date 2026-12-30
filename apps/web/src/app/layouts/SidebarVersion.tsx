import { useQuery } from "@tanstack/react-query";

import { api, unwrap } from "@/shared/apiClient";
import { appVersion } from "@/shared/appVersion";
import { cn } from "@/shared/cn";

export type SidebarVersionProps = {
  /** The 72 px icon rail: the number only. */
  rail?: boolean;
  /** The web build's version; a test passes a release number. */
  webVersion?: string;
};

/**
 * SidebarVersion is the footer of the sidebar: the version of this web build, so
 * a problem report can name it (docs/conventions/versioning.md, section 3).
 * When the server's version differs, the browser still runs an older build: it
 * says so and never blocks. A "dev" web build (pnpm dev) is not compared.
 */
export function SidebarVersion({ rail = false, webVersion = appVersion }: SidebarVersionProps) {
  const health = useQuery({
    queryKey: ["health"],
    queryFn: async () => unwrap(await api.GET("/api/v1/health")),
  });
  const serverVersion = health.data?.version;
  const differs = webVersion !== "dev" && serverVersion !== undefined && serverVersion !== webVersion;

  return (
    <footer
      className={cn("shrink-0 border-t border-line py-2 text-center text-xs text-ink-muted", rail ? "px-1" : "px-4")}
    >
      <p className="truncate" title={`Versi ${webVersion}`}>
        {rail ? <span className="sr-only">Versi </span> : "Versi "}
        {webVersion}
      </p>
      {differs && (
        <p role="status" className={cn("mt-1 text-warning", rail && "sr-only")}>
          Versi aplikasi dan server ({serverVersion}) berbeda; muat ulang halaman
        </p>
      )}
    </footer>
  );
}
