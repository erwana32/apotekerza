import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AboutDialog } from "./AboutDialog";

const health = vi.hoisted(() => ({ GET: vi.fn() }));

vi.mock("@/shared/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/apiClient")>()),
  api: health,
}));

const DIFFERENT = "Versi aplikasi dan server berbeda; muat ulang halaman";

function renderDialog(webVersion: string, onClose = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <AboutDialog onClose={onClose} webVersion={webVersion} />
    </QueryClientProvider>,
  );
  return onClose;
}

function serverAnswers(version: string) {
  health.GET.mockResolvedValue({ data: { status: "ok", version }, response: { ok: true, status: 200 } });
}

describe("AboutDialog", () => {
  beforeEach(() => health.GET.mockReset());

  it("shows both versions and stays quiet when they match", async () => {
    serverAnswers("v0.1.0");
    renderDialog("v0.1.0");
    await waitFor(() => expect(screen.getAllByText("v0.1.0")).toHaveLength(2));
    expect(screen.queryByText(DIFFERENT)).not.toBeInTheDocument();
  });

  it("says so when they differ, and can still be closed", async () => {
    serverAnswers("v0.2.0");
    const onClose = renderDialog("v0.1.0");
    expect(await screen.findByText(DIFFERENT)).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "Tutup" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("does not compare a development web build", async () => {
    serverAnswers("v0.1.0");
    renderDialog("dev");
    expect(await screen.findByText("v0.1.0")).toBeInTheDocument();
    expect(screen.queryByText(DIFFERENT)).not.toBeInTheDocument();
  });

  it("says the server version cannot be read", async () => {
    health.GET.mockResolvedValue({ error: {}, response: { ok: false, status: 500 } });
    renderDialog("v0.1.0");
    expect(await screen.findByText("Tidak dapat dibaca")).toBeInTheDocument();
    expect(screen.queryByText(DIFFERENT)).not.toBeInTheDocument();
  });
});
