export type SkuSearchPage = { codes: string[]; nextCursor?: string };

/**
 * The search function injected by the caller. It must use the generated client
 * (`ListProducts`, whose `search` matches the SKU) and follow `nextCursor`.
 * Injecting it keeps the suffix rule testable without a network.
 */
export type SkuSearch = (search: string, cursor?: string) => Promise<SkuSearchPage>;

function isBaseOrSuffix(code: string, baseCode: string): boolean {
  if (code === baseCode) {
    return true;
  }
  if (!code.startsWith(`${baseCode}-`)) {
    return false;
  }
  return /^\d+$/.test(code.slice(baseCode.length + 1));
}

/**
 * resolveSkuCollision returns the base code when free, otherwise the smallest
 * free `-N` suffix >= 2. Only codes equal to the base or `base-N` count; a
 * longer name such as `base-EXTRA` is a different product code.
 */
export async function resolveSkuCollision(baseCode: string, search: SkuSearch): Promise<string> {
  const used = new Set<string>();
  let cursor: string | undefined;

  do {
    const page: SkuSearchPage = await search(baseCode, cursor);
    for (const code of page.codes) {
      if (isBaseOrSuffix(code, baseCode)) {
        used.add(code);
      }
    }
    cursor = page.nextCursor;
  } while (cursor);

  if (!used.has(baseCode)) {
    return baseCode;
  }

  let suffix = 2;
  while (used.has(`${baseCode}-${suffix}`)) {
    suffix += 1;
  }
  return `${baseCode}-${suffix}`;
}
