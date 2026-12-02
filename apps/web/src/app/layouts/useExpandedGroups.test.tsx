import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useExpandedGroups } from "./useExpandedGroups";

const KEY = "apotekerza.sidebar.groups";

describe("useExpandedGroups", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("opens the group of the current route and leaves the others closed", () => {
    const { result } = renderHook(() => useExpandedGroups("Master Data"));
    expect(result.current.isOpen("Master Data")).toBe(true);
    expect(result.current.isOpen("Identitas")).toBe(false);
  });

  it("lets several groups be open at the same time", () => {
    const { result } = renderHook(() => useExpandedGroups("Master Data"));
    act(() => result.current.toggle("Identitas"));
    act(() => result.current.toggle("Dashboard"));
    expect(result.current.isOpen("Master Data")).toBe(true);
    expect(result.current.isOpen("Identitas")).toBe(true);
    expect(result.current.isOpen("Dashboard")).toBe(true);
  });

  it("closes a group by hand, even the current one", () => {
    const { result } = renderHook(() => useExpandedGroups("Master Data"));
    act(() => result.current.toggle("Master Data"));
    expect(result.current.isOpen("Master Data")).toBe(false);
  });

  it("opens the new group when the route moves, without closing the others", () => {
    const { result, rerender } = renderHook(({ group }) => useExpandedGroups(group), {
      initialProps: { group: "Master Data" as string | undefined },
    });
    rerender({ group: "Identitas" });
    expect(result.current.isOpen("Master Data")).toBe(true);
    expect(result.current.isOpen("Identitas")).toBe(true);
  });

  it("remembers the open groups across a reload", () => {
    const first = renderHook(() => useExpandedGroups(undefined));
    act(() => first.result.current.toggle("Identitas"));
    expect(window.localStorage.getItem(KEY)).toBe('["Identitas"]');

    const second = renderHook(() => useExpandedGroups(undefined));
    expect(second.result.current.isOpen("Identitas")).toBe(true);
  });

  it("ignores junk in storage", () => {
    window.localStorage.setItem(KEY, "{not json");
    const { result } = renderHook(() => useExpandedGroups(undefined));
    expect(result.current.isOpen("Identitas")).toBe(false);
  });

  it("still works when storage throws", () => {
    const getItem = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("storage blocked");
    });
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("storage blocked");
    });
    const { result } = renderHook(() => useExpandedGroups("Master Data"));
    act(() => result.current.toggle("Identitas"));
    expect(result.current.isOpen("Identitas")).toBe(true);
    getItem.mockRestore();
    setItem.mockRestore();
  });
});
