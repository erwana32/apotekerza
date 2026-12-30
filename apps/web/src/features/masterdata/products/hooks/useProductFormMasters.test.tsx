import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useProductFormMasters } from "./useProductFormMasters";

const hasPermission = vi.hoisted(() => vi.fn());
const categories = vi.hoisted(() => vi.fn());
const units = vi.hoisted(() => vi.fn());
const racks = vi.hoisted(() => vi.fn());
const createCategory = vi.hoisted(() => vi.fn());
const createUnit = vi.hoisted(() => vi.fn());
const createRack = vi.hoisted(() => vi.fn());

vi.mock("@/shared/auth/AuthProvider", () => ({ useAuth: () => ({ hasPermission }) }));
vi.mock("@/features/masterdata/productCategories/hooks/useProductCategories", () => ({
  useProductCategoryOptions: categories,
  useCreateProductCategory: () => ({ mutateAsync: createCategory }),
}));
vi.mock("@/features/masterdata/units/hooks/useUnits", () => ({
  useUnitOptions: units,
  useCreateUnit: () => ({ mutateAsync: createUnit }),
}));
vi.mock("@/features/masterdata/racks/hooks/useRacks", () => ({
  useRackOptions: racks,
  useCreateRack: () => ({ mutateAsync: createRack }),
}));

function loaded(items: unknown[] = []) {
  return { items, isLoading: false, isError: false, error: null, refetch: vi.fn() };
}

beforeEach(() => {
  vi.clearAllMocks();
  hasPermission.mockReturnValue(true);
  categories.mockReturnValue(loaded([{ id: "c1", name: "Obat Bebas", isActive: true }]));
  units.mockReturnValue(loaded([{ id: "u1", name: "Tablet", isActive: true }]));
  racks.mockReturnValue(loaded([{ id: "r1", name: "Rak Utama", isActive: true }]));
});

describe("useProductFormMasters", () => {
  it("returns every entry of both masters", () => {
    const { result } = renderHook(() => useProductFormMasters());

    expect(result.current.categories).toEqual([{ id: "c1", name: "Obat Bebas", isActive: true }]);
    expect(result.current.units).toEqual([{ id: "u1", name: "Tablet", isActive: true }]);
    expect(result.current.racks).toEqual([{ id: "r1", name: "Rak Utama", isActive: true }]);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.isError).toBe(false);
  });

  it("offers a quick-add call only for the master the user may write", () => {
    hasPermission.mockImplementation((permission: string) => permission === "ms.unit.write");
    const { result } = renderHook(() => useProductFormMasters());

    expect(result.current.quickAdd.category).toBeUndefined();
    expect(result.current.quickAdd.unit).toBeDefined();
    expect(result.current.quickAdd.rack).toBeUndefined();
  });

  it("offers no quick-add call at all without either write permission", () => {
    hasPermission.mockReturnValue(false);
    const { result } = renderHook(() => useProductFormMasters());

    expect(result.current.quickAdd).toEqual({
      category: undefined,
      unit: undefined,
      rack: undefined,
    });
  });

  it("sends only the name to the create call of the master", async () => {
    createCategory.mockResolvedValue({ id: "c2" });
    createUnit.mockResolvedValue({ id: "u2" });
    createRack.mockResolvedValue({ id: "r2" });
    const { result } = renderHook(() => useProductFormMasters());

    await result.current.quickAdd.category?.({ name: "Suplemen", isActive: true });
    await result.current.quickAdd.unit?.({ name: "Botol", isActive: true });
    await result.current.quickAdd.rack?.({ name: "Rak A1", isActive: true });

    expect(createCategory).toHaveBeenCalledWith({ name: "Suplemen" });
    expect(createUnit).toHaveBeenCalledWith({ name: "Botol" });
    expect(createRack).toHaveBeenCalledWith({ name: "Rak A1" });
  });

  it("is loading while either master is, and reports the first failure", () => {
    units.mockReturnValue({ ...loaded(), isLoading: true });
    const loadingHook = renderHook(() => useProductFormMasters());
    expect(loadingHook.result.current.isLoading).toBe(true);

    const failure = new Error("units failed");
    categories.mockReturnValue({ ...loaded(), isError: true, error: new Error("categories failed") });
    units.mockReturnValue({ ...loaded(), isError: true, error: failure });
    const failingHook = renderHook(() => useProductFormMasters());
    expect(failingHook.result.current.isError).toBe(true);
    expect((failingHook.result.current.error as Error).message).toBe("categories failed");
  });

  it("retries only the master that failed", () => {
    const categoriesRefetch = vi.fn();
    const unitsRefetch = vi.fn();
    const racksRefetch = vi.fn();
    categories.mockReturnValue({ ...loaded(), refetch: categoriesRefetch });
    units.mockReturnValue({ ...loaded(), isError: true, error: new Error("x"), refetch: unitsRefetch });
    racks.mockReturnValue({ ...loaded(), refetch: racksRefetch });
    const { result } = renderHook(() => useProductFormMasters());

    result.current.retry();

    expect(unitsRefetch).toHaveBeenCalledTimes(1);
    expect(categoriesRefetch).not.toHaveBeenCalled();
    expect(racksRefetch).not.toHaveBeenCalled();
  });
});
