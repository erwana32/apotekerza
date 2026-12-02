/**
 * Margin preview only: the server never uses this value. All arithmetic is
 * integer cents with BigInt, so a decimal string never becomes a float.
 */
export type UnitMargin = {
  /** Decimal string, or null when the selling price is zero. */
  amount: string | null;
  /** Percent multiplied by 10, for display with one decimal. */
  percentTenths: bigint | null;
};

function toCents(value: string): bigint {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0").slice(0, 2) || "0");
}

function centsToDecimal(cents: bigint): string {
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

/**
 * marginForUnit subtracts the reference cost (never batch cost) multiplied by
 * the unit's conversion factor from its selling price, then derives the margin
 * percent from the selling price.
 */
export function marginForUnit(
  sellingPrice: string,
  referenceCost: string,
  conversionFactor: number,
): UnitMargin {
  const priceCents = toCents(sellingPrice);
  if (priceCents === 0n) {
    return { amount: null, percentTenths: null };
  }
  const costCents = toCents(referenceCost) * BigInt(conversionFactor);
  const amountCents = priceCents - costCents;
  return {
    amount: centsToDecimal(amountCents),
    percentTenths: roundedDivide(amountCents * 1000n, priceCents),
  };
}
