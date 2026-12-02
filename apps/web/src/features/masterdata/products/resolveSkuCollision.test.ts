import { describe, expect, it, vi } from "vitest";

import { resolveSkuCollision, type SkuSearch } from "./resolveSkuCollision";

const BASE = "OB-PAR500MG";

describe("resolveSkuCollision", () => {
  it("returns the base code when it is free", async () => {
    const search = vi.fn().mockResolvedValue({ codes: ["OB-OBABATSIR60ML"] });

    expect(await resolveSkuCollision(BASE, search)).toBe(BASE);
    expect(search).toHaveBeenCalledWith(BASE, undefined);
  });

  it("appends -2 when the base code is taken", async () => {
    const search: SkuSearch = vi.fn().mockResolvedValue({ codes: [BASE] });

    expect(await resolveSkuCollision(BASE, search)).toBe(`${BASE}-2`);
  });

  it("finds the smallest free suffix when -2 is also taken", async () => {
    const search: SkuSearch = vi.fn().mockResolvedValue({ codes: [BASE, `${BASE}-2`] });

    expect(await resolveSkuCollision(BASE, search)).toBe(`${BASE}-3`);
  });

  it("follows every page and ignores codes that are not base-N", async () => {
    const search = vi
      .fn()
      .mockResolvedValueOnce({
        codes: [`${BASE}-2`, "OB-PAR500MGX", `${BASE}-EKSTRA`],
        nextCursor: "next-page",
      })
      .mockResolvedValueOnce({ codes: [BASE, `${BASE}-3`] });

    expect(await resolveSkuCollision(BASE, search)).toBe(`${BASE}-4`);
    expect(search).toHaveBeenNthCalledWith(1, BASE, undefined);
    expect(search).toHaveBeenNthCalledWith(2, BASE, "next-page");
  });
});
