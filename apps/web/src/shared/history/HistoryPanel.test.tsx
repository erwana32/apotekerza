import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { HistoryPanel } from "./HistoryPanel";

const get = vi.hoisted(() => vi.fn());

vi.mock("@/shared/apiClient", () => ({
  api: { GET: get },
  unwrap: async (result: { data?: unknown }) => result.data,
}));

const auth = vi.hoisted((): { hasPermission: (permission: string) => boolean } => ({
  hasPermission: () => true,
}));

vi.mock("@/shared/auth/AuthProvider", () => ({
  useAuth: () => auth,
}));

const event = {
  id: "01a230ac-0000-7000-8000-000000000001",
  actorUserId: "01a230ac-bd52-7762-b608-fd0ad9503fc8",
  action: "update",
  entity: "user",
  entityId: "01a230ac-0000-7000-8000-000000000002",
  changes: {
    displayName: { from: null, to: "Budi" },
    groupIds: { from: [], to: ["01a230ac-0000-7000-8000-000000000003"] },
  },
  createdAt: "2026-11-30T10:00:00Z",
};

function renderPanel() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <HistoryPanel
        entity="user"
        entityId={event.entityId}
        groupNames={{ "01a230ac-0000-7000-8000-000000000003": "Kasir" }}
      />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  get.mockReset();
  auth.hasPermission = () => true;
  get.mockImplementation(async (path: string) => {
    if (path === "/api/v1/identity/audit-events") {
      return { data: { items: [event] } };
    }
    if (path === "/api/v1/identity/users/{userId}") {
      return { data: { displayName: "Admin Uji" } };
    }
    return { data: undefined };
  });
});

describe("HistoryPanel", () => {
  it("renders the actor name, the Indonesian action label, and readable changes", async () => {
    renderPanel();

    expect(await screen.findByText("oleh Admin Uji")).toBeInTheDocument();
    expect(screen.getByText("Diubah")).toBeInTheDocument();
    expect(screen.getByText(/Nama tampilan:/)).toBeInTheDocument();
    expect(screen.getByText(/— → Budi/)).toBeInTheDocument();
    // Group ids are resolved when the page already loaded the groups.
    expect(screen.getByText(/tidak ada → Kasir/)).toBeInTheDocument();
  });

  it("falls back to a short actor id when the viewer cannot read users", async () => {
    auth.hasPermission = (permission) => permission === "identity.audit.read";
    renderPanel();

    expect(await screen.findByText("oleh 01a230ac")).toBeInTheDocument();
    expect(screen.queryByText("oleh Admin Uji")).not.toBeInTheDocument();
  });

  it("is hidden when the viewer lacks identity.audit.read", () => {
    auth.hasPermission = () => false;
    renderPanel();

    expect(screen.queryByText("Riwayat")).not.toBeInTheDocument();
    expect(get).not.toHaveBeenCalled();
  });
});
