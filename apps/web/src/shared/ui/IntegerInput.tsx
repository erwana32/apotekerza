import { INTEGER_SPEC } from "@/shared/moneyText";

import { DecimalInput, type DecimalInputProps } from "./DecimalInput";

export type IntegerInputProps = Omit<DecimalInputProps, "spec" | "prefix">;

/** IntegerInput is the field of a whole count, such as days. An empty field stays empty. */
export function IntegerInput(props: IntegerInputProps) {
  return <DecimalInput allowEmpty {...props} spec={INTEGER_SPEC} />;
}
