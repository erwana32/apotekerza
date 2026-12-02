import { useRef, type KeyboardEvent, type ReactNode } from "react";

import { cn } from "@/shared/cn";

export type TabItem = {
  id: string;
  label: string;
  /** Number of problems in the tab (for example fields with an error). Shown as text, not colour only. */
  problems?: number;
};

export type TabListProps = {
  /** Names the group of tabs for screen readers, for example "Bagian produk". */
  label: string;
  /** Shared prefix of the element ids; a `TabPanel` of the same screen uses the same one. */
  idPrefix: string;
  tabs: TabItem[];
  value: string;
  onChange: (id: string) => void;
  className?: string;
};

const tabId = (prefix: string, id: string) => `${prefix}-tab-${id}`;
const panelId = (prefix: string, id: string) => `${prefix}-panel-${id}`;

/**
 * TabList is the row of tabs of a form (WAI-ARIA tabs pattern): the selected tab
 * is the only one in the tab order, and the arrow keys, Home, and End move
 * between tabs. The selected tab is marked by a bar and bold text as well as
 * colour. Pair it with one `TabPanel` per tab.
 */
export function TabList({ label, idPrefix, tabs, value, onChange, className }: TabListProps) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  const select = (id: string) => {
    onChange(id);
    refs.current[id]?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = tabs.length - 1;
    const target =
      event.key === "ArrowRight"
        ? (index + 1) % tabs.length
        : event.key === "ArrowLeft"
          ? (index - 1 + tabs.length) % tabs.length
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : -1;
    if (target < 0) {
      return;
    }
    event.preventDefault();
    select(tabs[target].id);
  };

  return (
    <div role="tablist" aria-label={label} className={cn("flex gap-1 overflow-x-auto", className)}>
      {tabs.map((tab, index) => {
        const selected = tab.id === value;
        return (
          <button
            key={tab.id}
            ref={(node) => {
              refs.current[tab.id] = node;
            }}
            type="button"
            role="tab"
            id={tabId(idPrefix, tab.id)}
            aria-selected={selected}
            aria-controls={panelId(idPrefix, tab.id)}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              "relative -mb-px shrink-0 border-b-2 px-3 py-2 text-sm whitespace-nowrap",
              selected
                ? "border-brand-green-dark font-semibold text-ink"
                : "border-transparent text-ink-muted hover:bg-brand-pink-tint hover:text-ink",
            )}
          >
            {tab.label}
            {tab.problems ? (
              <span className="ml-2 rounded-full bg-danger-soft px-1.5 py-0.5 text-xs font-semibold text-danger">
                {tab.problems}
                <span className="sr-only"> kolom perlu diperbaiki</span>
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export type TabPanelProps = {
  idPrefix: string;
  id: string;
  /** The id of the selected tab. */
  value: string;
  children: ReactNode;
  className?: string;
};

/**
 * TabPanel keeps its content mounted while another tab is selected and only
 * hides it. A form needs this: the fields of a hidden tab stay registered, so
 * their values are saved and their errors are known.
 */
export function TabPanel({ idPrefix, id, value, children, className }: TabPanelProps) {
  return (
    <div
      role="tabpanel"
      id={panelId(idPrefix, id)}
      aria-labelledby={tabId(idPrefix, id)}
      hidden={value !== id}
      className={className}
    >
      {children}
    </div>
  );
}
