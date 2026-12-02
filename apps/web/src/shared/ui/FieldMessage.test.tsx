import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { FieldError, FieldHint } from "./FieldMessage";

describe("FieldHint and FieldError", () => {
  it("shows the hint text with an icon that screen readers skip, and keeps the id", () => {
    const { container } = render(<FieldHint id="x-hint">Gunakan 3–64 karakter.</FieldHint>);
    const hint = screen.getByText("Gunakan 3–64 karakter.").closest("p");
    expect(hint).toHaveAttribute("id", "x-hint");
    expect(hint).toHaveClass("text-xs", "text-ink-muted");
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("shows the error in the danger colour with its own icon, so it is not colour alone", () => {
    const { container } = render(<FieldError id="x-error">Nama wajib diisi.</FieldError>);
    const error = screen.getByText("Nama wajib diisi.").closest("p");
    expect(error).toHaveAttribute("id", "x-error");
    expect(error).toHaveClass("text-danger", "font-medium");
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });
});
