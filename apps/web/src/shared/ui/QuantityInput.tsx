import { QUANTITY_SPEC } from "@/shared/moneyText";

import { DecimalInput, type DecimalInputProps } from "./DecimalInput";

export type QuantityInputProps = Omit<DecimalInputProps, "spec" | "prefix" | "suffix">;

/**
 * QuantityInput is the field of a stock quantity (`numeric(18,4)`): up to four
 * decimals, shown without the zeros it does not need, so a stored `5.0000` shows
 * as `5` and `1250.5000` as `1.250,5`. The form keeps the API string.
 */
export function QuantityInput(props: QuantityInputProps) {
  return <DecimalInput {...props} spec={QUANTITY_SPEC} />;
}
