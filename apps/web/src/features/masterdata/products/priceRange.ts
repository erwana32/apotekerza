import { formatMoney } from "@/shared/format";

/** A price range filter as API decimal strings; an empty string is an open end. */
export type PriceRange = { min: string; max: string };

export const NO_RANGE: PriceRange = { min: "", max: "" };

/** An amount in cents, exact: money is never a float. */
function cents(value: string): bigint {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole + fraction.padEnd(2, "0").slice(0, 2));
}

/** A minimum above the maximum: the server would refuse it, so it is not sent. */
export function isInvertedRange({ min, max }: PriceRange): boolean {
  return min !== "" && max !== "" && cents(min) > cents(max);
}

/** The text of the filter chip, or `undefined` when the range filters nothing. */
export function priceRangeLabel(label: string, range: PriceRange): string | undefined {
  const { min, max } = range;
  if (isInvertedRange(range) || (min === "" && max === "")) {
    return undefined;
  }
  if (min !== "" && max !== "") {
    return `${label}: ${formatMoney(min)} – ${formatMoney(max)}`;
  }
  return min !== "" ? `${label}: mulai ${formatMoney(min)}` : `${label}: sampai ${formatMoney(max)}`;
}
