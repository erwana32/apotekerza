import { useId, type ComponentProps } from "react";

import { cn } from "@/shared/cn";

export type SwitchProps = Omit<ComponentProps<"input">, "type" | "role" | "children"> & {
  /** The name of the setting, for example "Dijual". It is the accessible name. */
  label: string;
  /** One line that says what the setting does; read after the name. */
  description?: string;
};

/**
 * Switch is a yes/no setting (docs/design-system.md, shared components): a
 * track and a knob, the name beside it, and one line of explanation under it.
 * It is a native checkbox with role "switch", so the keyboard (Space) and
 * screen readers work as they should, and state is shown by the knob position
 * as well as the colour. Use it for a setting that takes effect as a state of
 * the record ("Dijual", "Lacak per batch"); use a checkbox for choosing among
 * several items.
 */
export function Switch({ label, description, className, disabled, ...props }: SwitchProps) {
  const descriptionId = useId();
  return (
    <div className={className}>
      <label className={cn("flex items-center gap-3", disabled ? "cursor-not-allowed" : "cursor-pointer")}>
        <input
          {...props}
          type="checkbox"
          role="switch"
          disabled={disabled}
          aria-describedby={description ? descriptionId : undefined}
          className="peer sr-only"
        />
        <span
          aria-hidden="true"
          className={cn(
            "relative h-5 w-9 shrink-0 rounded-full bg-ink-muted transition-colors",
            "after:absolute after:top-0.5 after:left-0.5 after:size-4 after:rounded-full after:bg-surface after:shadow-sm after:transition-transform after:content-['']",
            "peer-checked:bg-brand-green-dark peer-checked:after:translate-x-4",
            "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-blue-dark",
            "peer-disabled:opacity-50",
          )}
        />
        <span className="text-sm font-medium text-ink">{label}</span>
      </label>
      {description && (
        <p id={descriptionId} className="mt-1 ml-12 text-xs text-ink-muted">
          {description}
        </p>
      )}
    </div>
  );
}
