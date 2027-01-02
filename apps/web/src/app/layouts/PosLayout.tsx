import type { ReactNode } from "react";

/**
 * PosLayout is the content layout of the POS screens, inside the app shell
 * (docs/design-system.md, section 2): a bar with the search and the total
 * across the top, then the lines with the payment panel on their right. Below
 * 1024 px the panel goes under the lines.
 */
export function PosLayout({ bar, cart, summary }: { bar: ReactNode; cart: ReactNode; summary: ReactNode }) {
  return (
    <div className="space-y-3">
      {bar}
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-w-0 space-y-3">{cart}</div>
        <aside className="space-y-3 lg:sticky lg:top-0">{summary}</aside>
      </div>
    </div>
  );
}
