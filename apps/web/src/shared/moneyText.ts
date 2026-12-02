/**
 * Text helpers of the money input. The screen shows an amount the Indonesian
 * way (`5.000,50`) while the form keeps the API's decimal string (`5000.50`).
 * Everything works on strings and digits, never on `Number`, so a large amount
 * cannot lose precision (AGENTS.md, rule 3).
 */

/** `numeric(18,2)`: at most 16 digits before the decimal point. */
const MAX_WHOLE_DIGITS = 16;

export type MoneyText = {
  /** What the input shows, for example `5.000,5`. */
  display: string;
  /** The API decimal string, for example `5000.5`; empty when nothing is typed. */
  value: string;
};

const group = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/**
 * moneyFromTyped reads what the user has typed so far. The comma is the decimal
 * separator; a dot is only the thousands mark and is ignored, because the
 * input puts it in by itself. At most two decimals are kept.
 */
export function moneyFromTyped(raw: string): MoneyText {
  const comma = raw.indexOf(",");
  const wholeDigits = (comma === -1 ? raw : raw.slice(0, comma))
    .replace(/\D/g, "")
    .slice(0, MAX_WHOLE_DIGITS);
  const fraction = comma === -1 ? "" : raw.slice(comma + 1).replace(/\D/g, "").slice(0, 2);
  if (wholeDigits === "" && comma === -1) {
    return { display: "", value: "" };
  }
  const whole = wholeDigits.replace(/^0+(?=\d)/, "") || "0";
  return {
    display: group(whole) + (comma === -1 ? "" : `,${fraction}`),
    value: whole + (fraction ? `.${fraction}` : ""),
  };
}

/** moneyFromApi shows an API decimal string in full: `5000.5` -> `5.000,50`. */
export function moneyFromApi(value: string): MoneyText {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) {
    return { display: "", value: "" };
  }
  const whole = match[1].replace(/^0+(?=\d)/, "");
  const fraction = (match[2] ?? "").padEnd(2, "0");
  return { display: `${group(whole)},${fraction}`, value: `${whole}.${fraction}` };
}

/**
 * moneyFinal completes the amount when the user leaves the field: two decimals
 * are always shown, and an empty field becomes `0,00` unless an empty amount is
 * allowed (an optional price such as HET).
 */
export function moneyFinal(value: string, allowEmpty: boolean): MoneyText {
  if (value === "") {
    return allowEmpty ? { display: "", value: "" } : moneyFromApi("0");
  }
  return moneyFromApi(value);
}
