import { useEffect, useLayoutEffect, useRef, useState, type ClipboardEvent } from "react";

import { cn } from "@/shared/cn";
import {
  decimalFinal,
  decimalFromApi,
  decimalFromTyped,
  isApiDecimal,
  type DecimalSpec,
} from "@/shared/moneyText";

import { Input, type InputProps } from "./Input";

export type DecimalInputProps = Omit<InputProps, "value" | "onChange" | "type" | "inputMode"> & {
  /** The API decimal string (`5000.00`, `5.0000`), or empty. */
  value: string;
  /** Called with the API decimal string as the user types and when they leave the field. */
  onValueChange: (value: string) => void;
  /** How many decimals, how many whole digits, and whether missing decimals are added (`moneyText`). */
  spec: DecimalSpec;
  /** An empty field stays empty (an optional value); otherwise it becomes zero. */
  allowEmpty?: boolean;
  /** A fixed mark at the left edge, for example `Rp`. */
  prefix?: string;
  /** A fixed mark at the right edge, for example `%`. */
  suffix?: string;
};

/**
 * DecimalInput is the one number field of the application, behind `MoneyInput`,
 * `QuantityInput`, and `PercentInput`. It shows the number the Indonesian way
 * (`5.000,5`: the comma is the decimal mark and the dot only groups thousands),
 * hands the form the plain decimal string the API uses (`5000.5`), and never
 * shows an API string as it is, because `5.0000` would read as five thousand to
 * an Indonesian reader. The text is kept apart from the value, so the caret
 * stays where the user typed even when a dot is inserted before it.
 */
export function DecimalInput({
  value,
  onValueChange,
  spec,
  allowEmpty = false,
  prefix,
  suffix,
  className,
  onBlur,
  onFocus,
  ...props
}: DecimalInputProps) {
  const [text, setText] = useState(() => decimalFromApi(value, spec).display);
  const emitted = useRef(value);
  const inputRef = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);

  // The form changed the value from outside (reset, loaded record): show it.
  useEffect(() => {
    if (value !== emitted.current) {
      emitted.current = value;
      setText(decimalFromApi(value, spec).display);
    }
  }, [value, spec]);

  useLayoutEffect(() => {
    if (caret.current !== null && inputRef.current) {
      inputRef.current.setSelectionRange(caret.current, caret.current);
      caret.current = null;
    }
  });

  const apply = (next: { display: string; value: string }) => {
    setText(next.display);
    if (next.value !== emitted.current) {
      emitted.current = next.value;
      onValueChange(next.value);
    }
  };

  const onPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData("text").trim();
    if (isApiDecimal(pasted, spec)) {
      event.preventDefault();
      apply(decimalFromApi(pasted, spec));
    }
  };

  return (
    <div className={cn("relative", className)}>
      {prefix && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-ink-muted"
        >
          {prefix}
        </span>
      )}
      <Input
        {...props}
        ref={inputRef}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        data-decimal=""
        data-prefix={prefix ? "" : undefined}
        className={cn("text-right tabular-nums", prefix && "pl-9", // A word such as "bulan" needs more room than a sign such as "%".
          suffix && (suffix.length > 2 ? "pr-16" : "pr-8"))}
        value={text}
        onFocus={(event) => {
          event.target.select();
          onFocus?.(event);
        }}
        onChange={(event) => {
          const raw = event.target.value;
          const before = raw
            .slice(0, event.target.selectionStart ?? raw.length)
            .replace(/[^\d,]/g, "").length;
          const next = decimalFromTyped(raw, spec);
          // Put the caret after the same digits it followed before the dots moved.
          let seen = 0;
          let position = next.display.length;
          if (before === 0) {
            position = 0;
          } else {
            for (let index = 0; index < next.display.length; index += 1) {
              if (/[\d,]/.test(next.display[index])) {
                seen += 1;
              }
              if (seen === before) {
                position = index + 1;
                break;
              }
            }
          }
          caret.current = position;
          apply(next);
        }}
        onPaste={onPaste}
        onBlur={(event) => {
          apply(decimalFinal(emitted.current, spec, allowEmpty));
          onBlur?.(event);
        }}
      />
      {suffix && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-ink-muted"
        >
          {suffix}
        </span>
      )}
    </div>
  );
}
