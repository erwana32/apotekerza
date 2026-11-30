import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { RouteGuard } from "./RouteGuard";

type AuthState = {
  user: { id: string } | null;
  isLoading: boolean;
  hasPermission: (permission: string) => boolean;
};

const auth = vi.hoisted<AuthState>(() => ({
  user: null,
  isLoading: false,
  hasPermission: () => false,
}));

vi.mock("./AuthProvider", () => ({
  useAuth: () => auth,
}));

function renderGuard() {
  return render(
    <MemoryRouter initialEntries={["/identity/users"]}>
      <Routes>
        <Route path="/login" element={<h1>Halaman masuk</h1>} />
        <Route
          path="/identity/users"
          element={
            <RouteGuard permission="identity.user.read" fallback={<h1>Tidak punya akses</h1>}>
              <h1>Daftar pengguna</h1>
            </RouteGuard>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe("RouteGuard", () => {
  it("redirects an unauthenticated user to the login page", () => {
    auth.user = null;
    auth.isLoading = false;
    renderGuard();
    expect(screen.getByRole("heading", { name: "Halaman masuk" })).toBeInTheDocument();
  });

  it("shows the fallback when the user lacks the permission", () => {
    auth.user = { id: "u1" };
    auth.isLoading = false;
    auth.hasPermission = () => false;
    renderGuard();
    expect(screen.getByRole("heading", { name: "Tidak punya akses" })).toBeInTheDocument();
  });

  it("renders the screen when the user holds the permission", () => {
    auth.user = { id: "u1" };
    auth.isLoading = false;
    auth.hasPermission = () => true;
    renderGuard();
    expect(screen.getByRole("heading", { name: "Daftar pengguna" })).toBeInTheDocument();
  });

  it("shows a loading indicator while the session is being read", () => {
    auth.user = null;
    auth.isLoading = true;
    renderGuard();
    expect(screen.getByText("Memuat sesi…")).toBeInTheDocument();
  });
});
