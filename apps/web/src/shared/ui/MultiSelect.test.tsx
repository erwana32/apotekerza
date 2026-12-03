import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { MultiSelect, type MultiSelectOption } from "./MultiSelect";

const options: MultiSelectOption[] = [
  { id: "a", name: "Antibiotik" },
  { id: "b", name: "Flu & Batuk" },
  { id: "c", name: "Obat Bebas" },
  { id: "old", name: "Obat Lama", isActive: false },
];

function Harness({ initial = [], max, readOnly }: { initial?: string[]; max?: number; readOnly?: boolean }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <label htmlFor="cat">Kategori</label>
      <MultiSelect
        id="cat"
        itemNoun="kategori"
        options={options}
        value={value}
        onChange={setValue}
        max={max}
        readOnly={readOnly}
        action={<button type="button">+</button>}
      />
      <output data-testid="value">{value.join(",")}</output>
    </>
  );
}

describe("MultiSelect", () => {
  it("has the accessible name of its label and offers only active, unchosen entries", () => {
    render(<Harness initial={["b"]} />);

    const select = screen.getByRole("combobox", { name: "Kategori" });
    const offered = Array.from(select.querySelectorAll("option")).map((option) => option.textContent);
    // Not the chosen one, and never the inactive one.
    expect(offered).toEqual(["Pilih kategori…", "Antibiotik", "Obat Bebas"]);
  });

  it("adds an entry as a chip when it is picked, and leaves the select ready for the next one", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    await user.selectOptions(screen.getByRole("combobox", { name: "Kategori" }), "c");

    const chips = screen.getByRole("list", { name: "kategori terpilih" });
    expect(chips).toHaveTextContent("Obat Bebas");
    expect(screen.getByTestId("value")).toHaveTextContent("c");
    expect(screen.getByRole("combobox", { name: "Kategori" })).toHaveValue("");
  });

  it("removes a chip with its own button, by keyboard, and moves focus back to the select", async () => {
    const user = userEvent.setup();
    render(<Harness initial={["a", "b"]} />);

    // Tab reaches the select first, then the control beside it, then each chip's remove button in order.
    await user.tab();
    await user.tab();
    await user.tab();
    const remove = screen.getByRole("button", { name: "Hapus kategori Antibiotik" });
    expect(remove).toHaveFocus();
    await user.keyboard("{Enter}");

    expect(screen.getByTestId("value")).toHaveTextContent(/^b$/);
    expect(screen.queryByRole("button", { name: "Hapus kategori Antibiotik" })).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Kategori" })).toHaveFocus();

    // Space presses a button too: select, then "+", then the one chip left.
    await user.tab();
    await user.tab();
    await user.keyboard(" ");
    expect(screen.getByTestId("value")).toHaveTextContent(/^$/);
  });

  it("disables the select at the limit and says so, but chips can still be removed", async () => {
    const user = userEvent.setup();
    render(<Harness initial={["a", "b", "c"]} max={3} />);

    const select = screen.getByRole("combobox", { name: "Kategori" });
    expect(select).toBeDisabled();
    expect(screen.getByRole("option", { name: "Sudah 3 kategori" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Hapus kategori Flu & Batuk" }));
    expect(screen.getByRole("combobox", { name: "Kategori" })).toBeEnabled();
  });

  it("shows an inactive entry the record already has as a chip with the word nonaktif", () => {
    render(<Harness initial={["old"]} />);

    const chip = screen.getByRole("list", { name: "kategori terpilih" });
    expect(chip).toHaveTextContent("Obat Lama");
    expect(chip).toHaveTextContent("nonaktif");
    expect(screen.getByRole("button", { name: "Hapus kategori Obat Lama" })).toBeInTheDocument();
  });

  it("shows an id it does not know without crashing", () => {
    render(<Harness initial={["zzz"]} />);
    expect(screen.getByRole("list", { name: "kategori terpilih" })).toHaveTextContent("tidak dikenal");
  });

  it("renders the control beside the select, and reports invalid and described-by on the select", () => {
    render(
      <MultiSelect
        id="cat"
        itemNoun="kategori"
        options={options}
        value={[]}
        onChange={vi.fn()}
        invalid
        describedBy="cat-error"
        action={<button type="button">Tambah</button>}
      />,
    );
    const select = screen.getByRole("combobox");
    expect(select).toBeInvalid();
    expect(select).toHaveAttribute("aria-describedby", "cat-error");
    expect(screen.getByRole("button", { name: "Tambah" })).toBeInTheDocument();
  });

  it("read-only shows the chips as values with no select and no remove button, or a dash", () => {
    const { unmount } = render(<Harness initial={["a", "b"]} readOnly />);
    expect(screen.getByRole("list", { name: "kategori terpilih" })).toHaveTextContent("AntibiotikFlu & Batuk");
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    unmount();

    render(<Harness readOnly />);
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });
});
