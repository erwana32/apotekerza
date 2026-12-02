import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { flash, useFlashNotice } from "./flashState";

function Probe() {
  const { notice } = useFlashNotice();
  const location = useLocation();
  return (
    <>
      <p>pesan: {notice ?? "tidak ada"}</p>
      <p>state: {location.state === null ? "kosong" : "ada"}</p>
    </>
  );
}

function renderAt(state: unknown) {
  render(
    <MemoryRouter initialEntries={[{ pathname: "/daftar", state }]}>
      <Routes>
        <Route path="/daftar" element={<Probe />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("flash notice", () => {
  it("builds navigation options that carry the message", () => {
    expect(flash("Tersimpan.")).toEqual({ state: { notice: "Tersimpan." } });
  });

  it("reads the message once and clears it from the history entry", async () => {
    renderAt({ notice: "Tersimpan." });
    expect(screen.getByText("pesan: Tersimpan.")).toBeInTheDocument();
    expect(await screen.findByText("state: kosong")).toBeInTheDocument();
  });

  it("ignores router state that is not a notice", () => {
    renderAt({ notice: 42 });
    expect(screen.getByText("pesan: tidak ada")).toBeInTheDocument();
  });
});
