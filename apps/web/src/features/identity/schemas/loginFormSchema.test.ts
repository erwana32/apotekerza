import { describe, expect, it } from "vitest";

import { loginFormSchema } from "./loginFormSchema";

describe("loginFormSchema", () => {
  it("accepts a username and password", () => {
    expect(loginFormSchema.safeParse({ username: "admin", password: "rahasia" }).success).toBe(true);
  });

  it("rejects an empty username with an Indonesian message", () => {
    const result = loginFormSchema.safeParse({ username: "", password: "rahasia" });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe("Nama pengguna wajib diisi.");
    }
  });

  it("rejects an empty password with an Indonesian message", () => {
    const result = loginFormSchema.safeParse({ username: "admin", password: "" });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toBe("Kata sandi wajib diisi.");
    }
  });

  it("treats a whitespace-only username as empty", () => {
    const result = loginFormSchema.safeParse({ username: "   ", password: "rahasia" });
    expect(result.success).toBe(false);
  });

  it("trims the username", () => {
    const result = loginFormSchema.parse({ username: "  admin  ", password: "rahasia" });
    expect(result.username).toBe("admin");
  });
});
