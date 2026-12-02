import { useEffect, useLayoutEffect, useRef, useState, type ClipboardEvent } from "react";

import { cn } from "@/shared/cn";
import { moneyFinal, moneyFromApi, moneyFromTyped } from "@/shared/moneyText";

import { Input, type InputProps } from "./Input";

export type MoneyInputProps = Omit<InputProps, "value" | "onChange" | "type" | "inputMode"> & {
  /** The API decimal string (`5000.00`), or empty. */
  value: string;
  /** Called with the API decimal string as the user types and when they leave the field. */
  onValueChange: (value: string) => void;
  /** An empty amount stays empty (an optional price); otherwise it becomes 0,00. */
  allowEmpty?: boolean;
};

/**
 * MoneyInput is the amount field. It shows `Rp` and the Indonesian format while
 * the user types (`5000` becomes `5.000`, the comma starts the decimals), adds
 * the missing `,00` when they leave the field, and hands the form the plain
 * decimal string the API expects. A pasted `5000.50` is read as an API amount.
 * The text is kept apart from the value, so the caret stays where the user
 * typed even when a dot is inserted before it.
 */
export function MoneyInput({
  value,
  onValueChange,
  allowEmpty = false,
  className,
  onBlur,
  onFocus,
  ...props
}: MoneyInputProps) {
  const [text, setText] = useState(() => moneyFromApi(value).display);
  const emitted = useRef(value);
  const inputRef = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);

  // The form changed the value from outside (reset, loaded record): show it.
  useEffect(() => {
    if (value !== emitted.current) {
      emitted.current = value;
      setText(moneyFromApi(value).display);
    }
  }, [value]);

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
    if (/^\d+\.\d{1,2}$/.test(pasted)) {
      event.preventDefault();
      apply(moneyFromApi(pasted));
    }
  };

  return (
    <div className={cn("relative", className)}>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-ink-muted"
      >
        Rp
      </span>
      <Input
        {...props}
        ref={inputRef}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        data-money=""
        className="pl-9 text-right tabular-nums"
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
          const next = moneyFromTyped(raw);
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
          apply(moneyFinal(emitted.current, allowEmpty));
          onBlur?.(event);
        }}
      />
    </div>
  );
}
