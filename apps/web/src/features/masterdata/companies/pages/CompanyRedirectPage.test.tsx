import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { CompanyRedirectPage } from "./CompanyRedirectPage";

const useAuth = vi.hoisted(() => vi.fn());

vi.mock("@/shared/auth/AuthProvider", () => ({ useAuth }));

const companyId = "0193b7a0-0000-7000-8000-000000000002";

describe("CompanyRedirectPage", () => {
  it("opens the detail of the company from the signed-in user's session", () => {
    useAuth.mockReturnValue({ user: { companyId }, isLoading: false });

    render(
      <MemoryRouter initialEntries={["/masterdata/companies"]}>
        <Routes>
          <Route path="/masterdata/companies" element={<CompanyRedirectPage />} />
          <Route path={`/masterdata/companies/${companyId}`} element={<p>Detail apotek</p>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("Detail apotek")).toBeInTheDocument();
  });

  it("explains the missing company when the session has none", () => {
    useAuth.mockReturnValue({ user: null, isLoading: false });

    render(
      <MemoryRouter>
        <CompanyRedirectPage />
      </MemoryRouter>,
    );

    expect(screen.getByText(/Data perusahaan tidak ditemukan/)).toBeInTheDocument();
  });
});
