const DISCOUNT_TYPES = [
  { value: "percent", label: "%", name: "persen" },
  { value: "amount", label: "Rp", name: "rupiah" },
] as const;

/** The "%" or "Rp" switch under a discount. */
export function DiscountTypeToggle({
  label,
  value,
  onChange,
}: {
  /** What the group is called, e.g. "Jenis diskon". */
  label: string;
  value: "percent" | "amount";
  onChange: (value: "percent" | "amount") => void;
}) {
  return (
    <div role="group" aria-label={label} className="mt-1 flex justify-end">
      {DISCOUNT_TYPES.map((type) => (
        <button
          key={type.value}
          type="button"
          aria-label={`${label} ${type.name}`}
          aria-pressed={value === type.value}
          onClick={() => onChange(type.value)}
          className="min-w-8 border border-line-control px-2 py-0.5 text-xs text-ink first:rounded-l-md last:rounded-r-md last:border-l-0 aria-pressed:border-brand-blue-dark aria-pressed:bg-brand-blue-dark aria-pressed:font-semibold aria-pressed:text-surface"
        >
          {type.label}
        </button>
      ))}
    </div>
  );
}
