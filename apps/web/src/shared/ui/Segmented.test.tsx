import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import { Segmented } from "./Segmented";

const OPTIONS = [
  { value: "a", label: "Obat" },
  { value: "b", label: "Alat kesehatan" },
  { value: "c", label: "Jasa", disabled: true, title: "Belum tersedia" },
];

function Harness({ disabled = false }: { disabled?: boolean }) {
  const [value, setValue] = useState("a");
  return <Segmented label="Jenis" options={OPTIONS} value={value} onChange={setValue} disabled={disabled} />;
}

describe("Segmented", () => {
  it("is a named radio group with the chosen option checked", () => {
    render(<Harness />);
    expect(screen.getByRole("radiogroup", { name: "Jenis" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Obat" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Alat kesehatan" })).not.toBeChecked();
  });

  it("changes the choice by click and by the arrow keys", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByText("Alat kesehatan"));
    expect(screen.getByRole("radio", { name: "Alat kesehatan" })).toBeChecked();

    screen.getByRole("radio", { name: "Alat kesehatan" }).focus();
    await user.keyboard("{ArrowLeft}");
    expect(screen.getByRole("radio", { name: "Obat" })).toBeChecked();
  });

  it("cannot choose a disabled option, and is all disabled when the form is read-only", async () => {
    const user = userEvent.setup();
    const first = render(<Harness />);
    expect(screen.getByRole("radio", { name: "Jasa" })).toBeDisabled();
    await user.click(screen.getByText("Jasa"));
    expect(screen.getByRole("radio", { name: "Obat" })).toBeChecked();
    first.unmount();

    render(<Harness disabled />);
    expect(screen.getByRole("radio", { name: "Obat" })).toBeDisabled();
  });
});

describe("Segmented error link", () => {
  it("points the group at its error and marks it invalid", () => {
    render(
      <>
        <Segmented
          label="Jenis"
          options={OPTIONS}
          value="a"
          onChange={() => {}}
          invalid
          aria-describedby="jenis-error"
        />
        <p id="jenis-error">Jenis tidak valid.</p>
      </>,
    );
    const group = screen.getByRole("radiogroup", { name: "Jenis" });
    expect(group).toHaveAttribute("aria-invalid", "true");
    expect(group).toHaveAccessibleDescription("Jenis tidak valid.");
  });
});

