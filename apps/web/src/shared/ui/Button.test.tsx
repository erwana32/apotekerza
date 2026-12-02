import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Button } from "./Button";

describe("Button", () => {
  it("is a plain button that does not submit by default", () => {
    render(<Button>Simpan</Button>);
    expect(screen.getByRole("button", { name: "Simpan" })).toHaveAttribute("type", "button");
  });

  it("while loading is disabled, announced as busy, and ignores clicks", async () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Menyimpan…
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Menyimpan…" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("is not busy when it is only disabled", () => {
    render(<Button disabled>Simpan</Button>);
    const button = screen.getByRole("button", { name: "Simpan" });
    expect(button).toBeDisabled();
    expect(button).not.toHaveAttribute("aria-busy");
  });

  it("renders the child element with asChild", () => {
    render(
      <Button asChild variant="secondary">
        <a href="/produk">Batal</a>
      </Button>,
    );
    expect(screen.getByRole("link", { name: "Batal" })).toHaveAttribute("href", "/produk");
  });
});
