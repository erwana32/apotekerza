/**
 * Preview arithmetic of a goods receipt. Everything is BigInt on the API decimal
 * strings, never a float (AGENTS.md, rule 3). The server computes what is
 * stored; these numbers only help the user check what they typed.
 */

/** A decimal string as an integer scaled by 10^decimals; anything else is zero. */
function scaled(value: string, decimals: number): bigint {
  const match = /^(\d+)(?:\.(\d*))?$/.exec(value);
  if (!match) {
    return 0n;
  }
  return BigInt(match[1] + (match[2] ?? "").slice(0, decimals).padEnd(decimals, "0"));
}

function unscaled(value: bigint, decimals: number): string {
  const digits = value.toString().padStart(decimals + 1, "0");
  return `${digits.slice(0, -decimals)}.${digits.slice(-decimals)}`;
}

/** Whether a decimal string is above zero. */
export function isPositive(value: string): boolean {
  return scaled(value, 4) > 0n;
}

/** The quantity in the product's smallest unit, e.g. 2 boxes of 100 are `200.0000`. */
export function baseQuantity(quantity: string, factor: number): string {
  return unscaled(scaled(quantity, 4) * BigInt(factor), 4);
}

/** The price of one entered unit, rounded half up; empty without a quantity. */
export function unitPrice(total: string, quantity: string): string {
  const units = scaled(quantity, 4);
  if (units === 0n) {
    return "";
  }
  return unscaled((scaled(total, 2) * 10_000n * 2n + units) / (units * 2n), 2);
}

/** The sum of money strings. */
export function sumMoney(values: string[]): string {
  return unscaled(
    values.reduce((sum, value) => sum + scaled(value, 2), 0n),
    2,
  );
}
