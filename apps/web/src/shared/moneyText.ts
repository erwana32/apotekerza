/**
 * Text helpers of the money input. The screen shows an amount the Indonesian
 * way (`5.000,50`) while the form keeps the API's decimal string (`5000.50`).
 * Everything works on strings and digits, never on `Number`, so a large amount
 * cannot lose precision (AGENTS.md, rule 3).
 */

/**
 * What one kind of number looks like: how many decimals it keeps, how many
 * digits may stand before the comma, and whether the missing decimals are added
 * when the user leaves the field (`5,00` for an amount) or left out (`5` for a
 * quantity stored as `5.0000`).
 */
export type DecimalSpec = { decimals: number; maxWhole: number; pad: boolean };

/** `numeric(18,2)`: at most 16 digits before the decimal point; `,00` is always shown. */
export const MONEY_SPEC: DecimalSpec = { decimals: 2, maxWhole: 16, pad: true };
/** `numeric(18,4)`: at most 14 digits before the decimal point; trailing zeros are not shown. */
export const QUANTITY_SPEC: DecimalSpec = { decimals: 4, maxWhole: 14, pad: false };
/** A percentage from 0 to 100 with at most two decimals. */
export const PERCENT_SPEC: DecimalSpec = { decimals: 2, maxWhole: 3, pad: false };
/** A whole count, such as days: no decimals, so a comma is ignored. */
export const INTEGER_SPEC: DecimalSpec = { decimals: 0, maxWhole: 9, pad: false };

export type MoneyText = {
  /** What the input shows, for example `5.000,5`. */
  display: string;
  /** The API decimal string, for example `5000.5`; empty when nothing is typed. */
  value: string;
};

const group = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/**
 * decimalFromTyped reads what the user has typed so far. The comma is the
 * decimal separator; a dot is only the thousands mark and is ignored, because
 * the input puts it in by itself. Extra decimals are dropped.
 */
export function decimalFromTyped(raw: string, spec: DecimalSpec): MoneyText {
  const comma = spec.decimals === 0 ? -1 : raw.indexOf(",");
  const wholeDigits = (comma === -1 ? raw : raw.slice(0, comma))
    .replace(/\D/g, "")
    .slice(0, spec.maxWhole);
  const fraction =
    comma === -1 ? "" : raw.slice(comma + 1).replace(/\D/g, "").slice(0, spec.decimals);
  if (wholeDigits === "" && comma === -1) {
    return { display: "", value: "" };
  }
  const whole = wholeDigits.replace(/^0+(?=\d)/, "") || "0";
  return {
    display: group(whole) + (comma === -1 ? "" : `,${fraction}`),
    value: whole + (fraction ? `.${fraction}` : ""),
  };
}

/**
 * decimalFromApi shows an API decimal string in full. An amount keeps its
 * decimals (`5000.5` -> `5.000,50`); a quantity drops the zeros it does not need
 * (`5.0000` -> `5`, `1250.5000` -> `1.250,5`), so `5.0000` is never read as a
 * number with a thousands dot. The value keeps the API's own decimals.
 */
export function decimalFromApi(value: string, spec: DecimalSpec): MoneyText {
  const match = new RegExp(`^(\\d+)(?:\\.(\\d{1,${Math.max(spec.decimals, 1)}}))?$`).exec(value.trim());
  if (!match) {
    return { display: "", value: "" };
  }
  const whole = match[1].replace(/^0+(?=\d)/, "");
  if (spec.pad) {
    const fraction = (match[2] ?? "").padEnd(spec.decimals, "0");
    return { display: `${group(whole)},${fraction}`, value: `${whole}.${fraction}` };
  }
  const fraction = match[2] ?? "";
  const shown = fraction.replace(/0+$/, "");
  return {
    display: group(whole) + (shown ? `,${shown}` : ""),
    value: whole + (fraction ? `.${fraction}` : ""),
  };
}

/**
 * decimalFinal completes the number when the user leaves the field: an amount
 * always shows its decimals, and an empty field becomes `0,00` unless an empty
 * value is allowed (an optional price such as HET, or a minimum stock).
 */
export function decimalFinal(value: string, spec: DecimalSpec, allowEmpty: boolean): MoneyText {
  if (value === "") {
    return allowEmpty ? { display: "", value: "" } : decimalFromApi("0", spec);
  }
  return decimalFromApi(value, spec);
}

/**
 * isApiDecimal tells a pasted API number (`5000.50`, `5.0000`) from an
 * Indonesian one with a thousands dot (`5.000`): after the dot an API number has
 * one or two digits, or four, never exactly three.
 */
export function isApiDecimal(text: string, spec: DecimalSpec): boolean {
  const match = /^\d+\.(\d+)$/.exec(text);
  return Boolean(match) && match![1].length <= spec.decimals && match![1].length !== 3;
}

export const moneyFromTyped = (raw: string): MoneyText => decimalFromTyped(raw, MONEY_SPEC);
export const moneyFromApi = (value: string): MoneyText => decimalFromApi(value, MONEY_SPEC);
export const moneyFinal = (value: string, allowEmpty: boolean): MoneyText =>
  decimalFinal(value, MONEY_SPEC, allowEmpty);
