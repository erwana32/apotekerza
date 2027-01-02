/**
 * Exact arithmetic on the API's decimal strings (AGENTS.md, rule 3: never
 * `Number`). The server computes every amount of a sale; the screen only needs
 * the change, the quick cash amounts, and a stock warning.
 */

/** The value scaled to `decimals` places, for example `toScaled("5.5", 2)` is 550. */
export function toScaled(value: string, decimals: number): bigint {
  const match = /^(\d+)(?:\.(\d+))?$/.exec(value.trim());
  if (!match) {
    return 0n;
  }
  const fraction = (match[2] ?? "").slice(0, decimals).padEnd(decimals, "0");
  return BigInt(match[1] + fraction);
}

export function fromScaled(value: bigint, decimals: number): string {
  const digits = value.toString().padStart(decimals + 1, "0");
  return `${digits.slice(0, -decimals)}.${digits.slice(-decimals)}`;
}

/** The change in rupiah, or null when the money does not cover the total. */
export function changeOf(tendered: string, total: string): string | null {
  const change = toScaled(tendered, 2) - toScaled(total, 2);
  return change < 0n ? null : fromScaled(change, 2);
}

/** Round amounts above the total that a customer is likely to hand over. */
export function quickAmounts(total: string): string[] {
  const cents = toScaled(total, 2);
  const amounts = [10_000n, 20_000n, 50_000n, 100_000n]
    .map((note) => note * 100n)
    .map((note) => ((cents + note - 1n) / note) * note)
    .filter((amount) => amount > cents);
  return [...new Set(amounts)].map((amount) => fromScaled(amount, 2));
}

/** One more of a quantity, as an API decimal string. */
export function addOne(quantity: string): string {
  return fromScaled(toScaled(quantity, 4) + 10_000n, 4);
}

/**
 * The products the cart asks more of than is in stock. Lines of one product
 * share its stock, which is counted in the smallest unit.
 */
export function shortProducts(
  lines: { productId: string; quantity: string; conversionFactor: number; availableQuantity: string }[],
): Set<string> {
  const asked = new Map<string, bigint>();
  const short = new Set<string>();
  for (const line of lines) {
    const total =
      (asked.get(line.productId) ?? 0n) + toScaled(line.quantity, 4) * BigInt(line.conversionFactor);
    asked.set(line.productId, total);
    if (total > toScaled(line.availableQuantity, 4)) {
      short.add(line.productId);
    }
  }
  return short;
}
