import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import { ListPager } from "./ListPager";
import { usePagedRows } from "./usePagedRows";

const rows = Array.from({ length: 230 }, (_, index) => index + 1);

function Harness({ hasMore = false }: { hasMore?: boolean }) {
  const pager = usePagedRows({ rows, hasMore, isFetchingMore: false, fetchMore: () => undefined, resetKey: "" });
  return (
    <>
      <ul>
        {pager.rows.map((row) => (
          <li key={row}>Baris {row}</li>
        ))}
      </ul>
      <ListPager pager={pager} />
    </>
  );
}

describe("ListPager", () => {
  beforeEach(() => window.localStorage.clear());

  it("lists the five page sizes", () => {
    render(<Harness />);
    const options = screen.getByRole("combobox", { name: "Baris per halaman" }).querySelectorAll("option");
    expect([...options].map((option) => option.value)).toEqual(["10", "20", "50", "100", "200"]);
  });

  it("shows the range and the total, and the buttons move between pages", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    expect(screen.getByText("1–20 dari 230")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Halaman sebelumnya" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Halaman berikutnya" }));
    expect(screen.getByText("21–40 dari 230")).toBeInTheDocument();
    expect(screen.getByText("Baris 21")).toBeInTheDocument();
    expect(screen.queryByText("Baris 20")).not.toBeInTheDocument();
  });

  it("shows 200 rows on a page of 200, and the rest on the next", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.selectOptions(screen.getByRole("combobox", { name: "Baris per halaman" }), "200");
    expect(screen.getAllByRole("listitem")).toHaveLength(200);
    expect(screen.getByText("1–200 dari 230")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Halaman berikutnya" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(30);
    expect(screen.getByRole("button", { name: "Halaman berikutnya" })).toBeDisabled();
  });

  it("leaves out the total while the server still has more rows", () => {
    render(<Harness hasMore />);
    expect(screen.getByText("1–20")).toBeInTheDocument();
    expect(screen.queryByText(/dari/)).not.toBeInTheDocument();
  });
});
