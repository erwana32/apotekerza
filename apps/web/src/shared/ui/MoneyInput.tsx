import { MONEY_SPEC } from "@/shared/moneyText";

import { DecimalInput, type DecimalInputProps } from "./DecimalInput";

export type MoneyInputProps = Omit<DecimalInputProps, "spec" | "prefix" | "suffix">;

/**
 * MoneyInput is the amount field: `Rp`, the Indonesian format while typing
 * (`5000` becomes `5.000`, the comma starts the decimals), the missing `,00`
 * added when the user leaves the field, and the plain API string (`5000.00`)
 * handed to the form. A pasted `5000.50` is read as an API amount. An empty
 * amount becomes `0,00` unless `allowEmpty` (an optional price such as HET).
 */
export function MoneyInput(props: MoneyInputProps) {
  return <DecimalInput {...props} spec={MONEY_SPEC} prefix="Rp" />;
}
