import { ChevronDown } from "lucide-react";
import { useId, useState, type KeyboardEvent, type Ref } from "react";

import { cn } from "@/shared/cn";
import { Input } from "@/shared/ui/Input";

export type SearchSelectProps = {
  id: string;
  options: { value: string; label: string }[];
  /** The chosen value, or empty. */
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  invalid?: boolean;
  "aria-describedby"?: string;
  className?: string;
  ref?: Ref<HTMLInputElement>;
};

/**
 * SearchSelect is a choice from a long list that is searched by typing. The list
 * always opens below the field and scrolls inside itself, so it never jumps over
 * the field as a native select menu can. Arrows and Enter choose; Enter never
 * submits the form from here.
 */
export function SearchSelect({ id, options, value, onChange, onBlur, className, ref, ...props }: SearchSelectProps) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  /** What is typed while searching; null shows the chosen entry. */
  const [search, setSearch] = useState<string | null>(null);
  const [active, setActive] = useState(0);

  const chosen = options.find((option) => option.value === value)?.label ?? "";
  const text = (search ?? "").trim().toLocaleLowerCase("id");
  const shown = options.filter((option) => option.label.toLocaleLowerCase("id").includes(text));

  const close = () => {
    setOpen(false);
    setSearch(null);
    setActive(0);
  };

  const pick = (next: string) => {
    onChange(next);
    close();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      if (open && shown[active]) {
        pick(shown[active].value);
      }
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((index) => (open ? Math.max(0, Math.min(index + step, shown.length - 1)) : 0));
      setOpen(true);
    } else if (event.key === "Escape" && open) {
      event.stopPropagation();
      close();
    }
  };

  return (
    <div className={cn("relative", className)}>
      <Input
        {...props}
        id={id}
        ref={ref}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && shown[active] ? `${listId}-${shown[active].value}` : undefined}
        className="pr-9"
        autoComplete="off"
        value={search ?? chosen}
        onClick={() => setOpen(true)}
        onChange={(event) => {
          setSearch(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => {
          close();
          onBlur?.();
        }}
      />
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink-muted"
      />
      {open && (
        <ul
          id={listId}
          role="listbox"
          className="absolute top-full right-0 left-0 z-20 mt-1 max-h-60 overflow-y-auto overscroll-contain rounded-lg border border-line bg-surface py-1 shadow-md"
        >
          {shown.length === 0 && <li className="px-3 py-1.5 text-sm text-ink-muted">Tidak ada yang cocok.</li>}
          {shown.map((option, index) => (
            <li
              key={option.value}
              id={`${listId}-${option.value}`}
              role="option"
              aria-selected={option.value === value}
              className={cn("cursor-pointer px-3 py-1.5 text-sm text-ink", index === active && "bg-brand-pink-tint")}
              onMouseEnter={() => setActive(index)}
              // Before the input loses focus.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(option.value)}
            >
              {option.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
