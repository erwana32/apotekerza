import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { LoginPage } from "./LoginPage";

vi.mock("@/shared/auth/AuthProvider", () => ({
  useAuth: () => ({ user: null, login: { mutateAsync: vi.fn(), isPending: false } }),
}));

function renderLogin(state?: unknown) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: "/login", state }]}>
      <LoginPage />
    </MemoryRouter>,
  );
}

describe("LoginPage", () => {
  it("says the session ended when the user was sent here by an expired session", () => {
    renderLogin({ from: "/masterdata/products", reason: "expired" });
    expect(screen.getByRole("status")).toHaveTextContent("Sesi Anda sudah berakhir. Silakan masuk kembali.");
  });

  it("shows no notice on an ordinary visit", () => {
    renderLogin();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
