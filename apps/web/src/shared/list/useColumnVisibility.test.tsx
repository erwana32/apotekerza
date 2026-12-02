import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { useColumnVisibility, type ColumnDef } from "./useColumnVisibility";

const KEY = "test.columns";
const COLUMNS: ColumnDef[] = [
  { id: "name", label: "Nama", defaultVisible: true, locked: true },
  { id: "code", label: "SKU", defaultVisible: true },
  { id: "barcode", label: "Barcode", defaultVisible: false },
];

beforeEach(() => window.localStorage.clear());

describe("useColumnVisibility", () => {
  it("starts from the defaults and always shows a locked column", () => {
    const { result } = renderHook(() => useColumnVisibility(KEY, COLUMNS));
    expect(result.current.isVisible("code")).toBe(true);
    expect(result.current.isVisible("barcode")).toBe(false);
    expect(result.current.isVisible("name")).toBe(true);
  });

  it("toggles a column, remembers it, and resets to the defaults", () => {
    const first = renderHook(() => useColumnVisibility(KEY, COLUMNS));
    act(() => first.result.current.toggle("barcode"));
    expect(first.result.current.isVisible("barcode")).toBe(true);
    first.unmount();

    const second = renderHook(() => useColumnVisibility(KEY, COLUMNS));
    expect(second.result.current.isVisible("barcode")).toBe(true);

    act(() => second.result.current.reset());
    expect(second.result.current.isVisible("barcode")).toBe(false);
    expect(JSON.parse(window.localStorage.getItem(KEY) ?? "[]")).toEqual(["name", "code"]);
  });

  it("shows or hides every optional column at once and remembers it", () => {
    const { result } = renderHook(() => useColumnVisibility(KEY, COLUMNS));
    act(() => result.current.setAll(true));
    expect(result.current.isVisible("barcode")).toBe(true);
    expect(JSON.parse(window.localStorage.getItem(KEY) ?? "[]")).toEqual(["code", "barcode"]);

    act(() => result.current.setAll(false));
    expect(result.current.isVisible("code")).toBe(false);
    expect(result.current.isVisible("name")).toBe(true); // locked
  });

  it("ignores remembered ids that no longer exist or are not a list", () => {
    window.localStorage.setItem(KEY, JSON.stringify(["barcode", "gone"]));
    const { result } = renderHook(() => useColumnVisibility(KEY, COLUMNS));
    expect(result.current.isVisible("barcode")).toBe(true);
    expect(result.current.isVisible("gone")).toBe(false);

    window.localStorage.setItem(KEY, "{broken");
    const fallback = renderHook(() => useColumnVisibility(KEY, COLUMNS));
    expect(fallback.result.current.isVisible("code")).toBe(true);
  });
});
