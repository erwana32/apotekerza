import { describe, expect, it } from "vitest";

import { appVersion, publicVersion } from "./appVersion";

describe("appVersion", () => {
  it("is dev when the build got no APP_VERSION", () => {
    expect(appVersion).toBe("dev");
  });

  it("drops the commit hash and keeps a release or candidate tag", () => {
    expect(publicVersion("v0.1.0")).toBe("v0.1.0");
    expect(publicVersion("v1.0.0-rc.1")).toBe("v1.0.0-rc.1");
    expect(publicVersion("v0.1.0-7-g3f2a9c1-dirty")).toBe("v0.1.0-7-dirty");
  });
});
