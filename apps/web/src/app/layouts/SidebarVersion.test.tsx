import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SidebarVersion } from "./SidebarVersion";

const health = vi.hoisted(() => ({ GET: vi.fn() }));

vi.mock("@/shared/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/apiClient")>()),
  api: health,
}));

function renderFooter(webVersion: string, rail = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <SidebarVersion webVersion={webVersion} rail={rail} />
    </QueryClientProvider>,
  );
  return client;
}

function serverAnswers(version: string) {
  health.GET.mockResolvedValue({ data: { status: "ok", version }, response: { ok: true, status: 200 } });
}

/** Waits until the server's answer has arrived, so "no warning" means something. */
async function settled(client: QueryClient) {
  await waitFor(() => expect(client.getQueryState(["health"])?.status).not.toBe("pending"));
}

describe("SidebarVersion", () => {
  beforeEach(() => health.GET.mockReset());

  it("shows the version and stays quiet when the server matches", async () => {
    serverAnswers("v0.1.0");
    await settled(renderFooter("v0.1.0"));
    expect(screen.getByRole("contentinfo")).toHaveTextContent("Versi v0.1.0");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("asks for a reload when the server differs", async () => {
    serverAnswers("v0.2.0");
    renderFooter("v0.1.0");
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Versi aplikasi dan server (v0.2.0) berbeda; muat ulang halaman",
    );
  });

  it("does not compare a development web build", async () => {
    serverAnswers("v0.1.0");
    await settled(renderFooter("dev", true));
    expect(screen.getByRole("contentinfo")).toHaveTextContent("Versi dev");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("keeps the web version when the server cannot be read", async () => {
    health.GET.mockResolvedValue({ error: {}, response: { ok: false, status: 500 } });
    await settled(renderFooter("v0.1.0"));
    expect(screen.getByRole("contentinfo")).toHaveTextContent("Versi v0.1.0");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
