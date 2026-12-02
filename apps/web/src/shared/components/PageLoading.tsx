import { Spinner } from "@/shared/ui/Spinner";

import { PageHeader } from "./PageHeader";

export type PageLoadingProps = {
  /** The screen that is loading, for example "Produk"; the record name is not known yet. */
  title: string;
  back?: { to: string; label: string };
  /** What is loading, for example "Memuat produk…". */
  label: string;
};

/**
 * PageLoading is a detail, edit, or create screen while its data loads: the
 * page header is already there (so the tab title and the way back are right and
 * the layout does not jump) with the loading indicator under it.
 */
export function PageLoading({ title, back, label }: PageLoadingProps) {
  return (
    <div>
      <PageHeader title={title} back={back} />
      <Spinner label={label} />
    </div>
  );
}
