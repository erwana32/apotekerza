/**
 * Margin helpers of the Harga tab. The server never uses these values: only the
 * selling price is saved. All arithmetic is integer cents with BigInt, so a
 * decimal string never becomes a float.
 */
export function toCents(value: string): bigint {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0").slice(0, 2) || "0");
}

export function centsToDecimal(cents: bigint): string {
  const negative = cents < 0n;
  const absolute = negative ? -cents : cents;
  return `${negative ? "-" : ""}${absolute / 100n}.${(absolute % 100n).toString().padStart(2, "0")}`;
}

/** roundedDivide divides two BigInts and rounds half away from zero. */
function roundedDivide(numerator: bigint, denominator: bigint): bigint {
  const negative = (numerator < 0n) !== (denominator < 0n);
  const positiveNumerator = numerator < 0n ? -numerator : numerator;
  const positiveDenominator = denominator < 0n ? -denominator : denominator;
  let quotient = positiveNumerator / positiveDenominator;
  if ((positiveNumerator % positiveDenominator) * 2n >= positiveDenominator) {
    quotient += 1n;
  }
  return negative ? -quotient : quotient;
}

/*
 * Two-way price helper (Harga tab). A percent is held as an integer scaled by
 * 100 (`2500n` is 25.00 %), so no step goes through a float.
 *   margin = (price - cost) / price      markup = (price - cost) / cost
 * `cost` is the unit's cost in cents (reference cost times the factor).
 */

/** Margin percent (scaled by 100), or null when the selling price is zero. */
export function marginScaled(priceCents: bigint, costCents: bigint): bigint | null {
  return priceCents === 0n ? null : roundedDivide((priceCents - costCents) * 10000n, priceCents);
}

/** Markup percent (scaled by 100), or null when the cost is zero. */
export function markupScaled(priceCents: bigint, costCents: bigint): bigint | null {
  return costCents === 0n ? null : roundedDivide((priceCents - costCents) * 10000n, costCents);
}

/** The price that gives this margin, or null when it cannot exist (100 % or more, or no cost). */
export function priceFromMargin(costCents: bigint, margin: bigint): bigint | null {
  if (costCents === 0n || margin >= 10000n) {
    return null;
  }
  return roundedDivide(costCents * 10000n, 10000n - margin);
}

/** The price that gives this markup, or null when it cannot exist (below -100 %, or no cost). */
export function priceFromMarkup(costCents: bigint, markup: bigint): bigint | null {
  if (costCents === 0n || markup <= -10000n) {
    return null;
  }
  return roundedDivide(costCents * (10000n + markup), 10000n);
}

/** Reads `33,33`, `-5,5`, or `25` (a dot also counts as the decimal mark) into a scaled percent. */
export function parsePercent(text: string): bigint | null {
  const match = /^(-?)(\d{1,6})(?:[,.](\d{0,2}))?$/.exec(text.trim());
  if (!match) {
    return null;
  }
  const [, sign, whole, fraction = ""] = match;
  const value = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0") || "0");
  return sign ? -value : value;
}

/** Shows a scaled percent the Indonesian way without trailing zeros: `3333n` is `33,33`, `2500n` is `25`. */
export function formatScaledPercent(scaled: bigint | null): string {
  if (scaled === null) {
    return "";
  }
  const negative = scaled < 0n;
  const absolute = negative ? -scaled : scaled;
  const fraction = (absolute % 100n).toString().padStart(2, "0").replace(/0+$/, "");
  const whole = (absolute / 100n).toString();
  return `${negative ? "-" : ""}${whole}${fraction ? `,${fraction}` : ""}`;
}

