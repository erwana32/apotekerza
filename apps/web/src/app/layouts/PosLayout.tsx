import type { ReactNode } from "react";

/**
 * PosLayout is the content layout of the POS screens, inside the app shell
 * (docs/design-system.md, section 2): the cart on one side, the total and the
 * actions on the other. Below 1024 px the actions go under the cart.
 */
export function PosLayout({ cart, summary }: { cart: ReactNode; summary: ReactNode }) {
  return (
    <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-3">{cart}</div>
      <aside className="space-y-3 lg:sticky lg:top-0">{summary}</aside>
    </div>
  );
}
