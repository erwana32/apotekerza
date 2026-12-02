import { Fragment, useId } from "react";

import { cn } from "@/shared/cn";
import { Tooltip } from "@/shared/ui/Tooltip";

export type SegmentedOption<T extends string> = {
  value: T;
  label: string;
  /** Shown but not selectable, for example a type that is not built yet. */
  disabled?: boolean;
  /** Shown as a tooltip on hover, for example why the option is disabled. */
  title?: string;
};

export type SegmentedProps<T extends string> = {
  /** Names the group for screen readers and is shown above it. */
  label: string;
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  /** The id of the error or hint under the group. */
  "aria-describedby"?: string;
  invalid?: boolean;
  className?: string;
};

/**
 * Segmented is a short row of exclusive choices (docs/design-system.md, shared
 * components), used instead of a select when there are only a few options and
 * all of them should be visible. It is a group of native radio buttons, so the
 * arrow keys and screen readers work without extra code; the selected segment
 * is green and bold, never colour alone.
 */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled = false,
  invalid = false,
  "aria-describedby": describedBy,
  className,
}: SegmentedProps<T>) {
  const name = useId();
  const labelId = useId();
  return (
    <div className={className}>
      <span id={labelId} className="block text-sm font-medium text-ink">
        {label}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        className="mt-1 inline-flex flex-wrap gap-1 rounded-lg border border-line-control bg-surface p-1"
      >
        {options.map((option) => {
          const off = disabled || option.disabled;
          const item = (
            <label className={cn("relative", off ? "cursor-not-allowed opacity-50" : "cursor-pointer")}>
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={value === option.value}
                disabled={off}
                onChange={() => onChange(option.value)}
                className="peer sr-only"
              />
              <span
                className={cn(
                  "block rounded-md px-3 py-1.5 text-sm text-ink",
                  "border border-transparent peer-checked:border-brand-green-dark peer-checked:bg-brand-green-soft peer-checked:font-semibold",
                  "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-1 peer-focus-visible:outline-brand-blue-dark",
                  !off && "peer-not-checked:hover:bg-brand-pink-tint",
                )}
              >
                {option.label}
              </span>
            </label>
          );
          return (
            <Fragment key={option.value}>
              {option.title ? (
                <Tooltip content={option.title} side="top">
                  {item}
                </Tooltip>
              ) : (
                item
              )}
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}
