import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SaleCreatePage } from "./SaleCreatePage";

const client = vi.hoisted(() => ({ POST: vi.fn() }));
const product = {
  id: "p1",
  code: "OBT-1",
  name: "Obat Uji",
  units: [
    { unitId: "tablet", unitName: "Tablet", conversionFactor: 1, sellingPriceAmount: "600.00" },
    { unitId: "strip", unitName: "Strip", conversionFactor: 10, sellingPriceAmount: "5550.00" },
  ],
};

vi.mock("@/shared/apiClient", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/apiClient")>()),
  api: client,
}));
vi.mock("@/features/masterdata/products/components/ProductSearchField", () => ({
  ProductSearchField: ({ onPick }: { onPick: (picked: unknown) => void }) => (
    <button type="button" onClick={() => onPick(product)}>
      Pilih Obat Uji
    </button>
  ),
}));

const answer = (data: unknown, status = 200) => ({ data, response: { ok: true, status } });
const refusal = (code: string, status: number, details = {}) => ({
  error: { code, message: code, details },
  response: { ok: false, status },
});

type Body = { lines: { quantity: string }[] };
let stock = "105.0000";
let blocked: string | undefined;
let saveAnswer: () => unknown;
const saved: Record<string, unknown>[] = [];

const previewOf = (body: Body) => ({
  totalAmount: `${600 * Number(body.lines[0].quantity)}.00`,
  lines: [
    {
      productId: "p1",
      unitId: "tablet",
      unitPrice: "600.00",
      totalAmount: `${600 * Number(body.lines[0].quantity)}.00`,
      conversionFactor: 1,
      availableQuantity: stock,
      baseUnitName: "Tablet",
      blockedReason: blocked,
    },
  ],
});

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <SaleCreatePage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

const payButton = () => screen.getByRole("button", { name: "Bayar (F2)" });

async function addProduct(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Pilih Obat Uji" }));
}

async function payWithExactMoney(user: ReturnType<typeof userEvent.setup>) {
  await waitFor(() => expect(payButton()).toBeEnabled());
  await user.keyboard("{F2}");
  const dialog = within(screen.getByRole("dialog"));
  await user.click(dialog.getByRole("button", { name: "Uang pas" }));
  await user.click(dialog.getByRole("button", { name: "Simpan penjualan" }));
}

beforeEach(() => {
  vi.clearAllMocks();
  stock = "105.0000";
  blocked = undefined;
  saved.length = 0;
  saveAnswer = () =>
    answer({ documentNumber: "PJ/2027/01/00001", totalAmount: "600.00", changeAmount: "0.00" }, 201);
  client.POST.mockImplementation((path: string, { body }: { body: Record<string, unknown> }) => {
    if (path.endsWith("/preview")) {
      return Promise.resolve(answer(previewOf(body as unknown as Body)));
    }
    saved.push(body);
    return Promise.resolve(saveAnswer());
  });
});

describe("SaleCreatePage", () => {
  it("sells the smallest unit for exact money and empties the cart", async () => {
    const user = renderPage();
    await addProduct(user);
    expect(await screen.findByText(/stok 105 Tablet/)).toBeInTheDocument();

    await payWithExactMoney(user);

    expect(await screen.findByText(/PJ\/2027\/01\/00001 tersimpan/)).toBeInTheDocument();
    expect(saved[0]).toMatchObject({
      lines: [{ productId: "p1", unitId: "tablet", quantity: "1" }],
      tenderedAmount: "600.00",
      expectedTotalAmount: "600.00",
    });
    expect(screen.getByText("Cari produk untuk mulai menjual.")).toBeInTheDocument();
  });

  it("counts a second pick of a product as one more of it", async () => {
    const user = renderPage();
    await addProduct(user);
    await addProduct(user);
    expect(screen.getByLabelText("Jumlah Obat Uji")).toHaveValue("2");
  });

  it.each([
    ["more than the stock", () => (stock = "0.0000"), "Stok tidak cukup."],
    ["a prescription drug", () => (blocked = "prescription"), /Memerlukan resep/],
  ])("does not let %s be paid", async (_name, arrange, message) => {
    arrange();
    const user = renderPage();
    await addProduct(user);
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(payButton()).toBeDisabled();
  });

  it("closes the payment and says so when the price changed", async () => {
    saveAnswer = () => refusal("PRICE_CHANGED", 409);
    const user = renderPage();
    await addProduct(user);
    await payWithExactMoney(user);

    expect(await screen.findByText(/Harga sudah berubah/)).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Jumlah Obat Uji")).toBeInTheDocument();
  });

  it("repeats a failed save with the same request id", async () => {
    saveAnswer = () => refusal("INTERNAL_ERROR", 500);
    const user = renderPage();
    await addProduct(user);
    await payWithExactMoney(user);
    const dialog = within(screen.getByRole("dialog"));
    await waitFor(() => expect(dialog.getByRole("button", { name: "Simpan penjualan" })).toBeEnabled());
    await user.click(dialog.getByRole("button", { name: "Simpan penjualan" }));

    await waitFor(() => expect(saved).toHaveLength(2));
    expect(saved[1].clientRequestId).toBe(saved[0].clientRequestId);
  });
});
