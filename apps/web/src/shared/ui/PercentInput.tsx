import { PERCENT_SPEC } from "@/shared/moneyText";

import { DecimalInput, type DecimalInputProps } from "./DecimalInput";

export type PercentInputProps = Omit<DecimalInputProps, "spec" | "prefix" | "suffix">;

/**
 * PercentInput is the field of a percentage from 0 to 100 (a tax rate): up to
 * two decimals with the comma as the decimal mark and a fixed `%` at the right
 * edge, so a stored `11.00` shows as `11`.
 */
export function PercentInput(props: PercentInputProps) {
  return <DecimalInput {...props} spec={PERCENT_SPEC} suffix="%" />;
}
