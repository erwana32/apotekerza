import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import { MoneyInput } from "./MoneyInput";

function Harness({ initial = "0.00", allowEmpty = false }: { initial?: string; allowEmpty?: boolean }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <MoneyInput aria-label="Harga" value={value} onValueChange={setValue} allowEmpty={allowEmpty} />
      <p data-testid="value">{value === "" ? "(kosong)" : value}</p>
      <button type="button" onClick={() => setValue("1500.00")}>
        Isi dari luar
      </button>
    </>
  );
}

const field = () => screen.getByLabelText("Harga");
const stored = () => screen.getByTestId("value").textContent;

describe("MoneyInput", () => {
  it("shows a loaded API amount in the Indonesian format", () => {
    render(<Harness initial="5000.00" />);
    expect(field()).toHaveValue("5.000,00");
  });

  it("formats while typing and hands over the plain API amount", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(field());
    await user.keyboard("1250000");
    expect(field()).toHaveValue("1.250.000");
    expect(stored()).toBe("1250000");
  });

  it("completes the decimals when the user leaves the field", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(field());
    await user.keyboard("5000");
    await user.tab();
    expect(field()).toHaveValue("5.000,00");
    expect(stored()).toBe("5000.00");
  });

  it("takes the comma as the decimal separator", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(field());
    await user.keyboard("5000,5");
    await user.tab();
    expect(field()).toHaveValue("5.000,50");
    expect(stored()).toBe("5000.50");
  });

  it("replaces the old amount when the field is entered, because it selects the text", async () => {
    const user = userEvent.setup();
    render(<Harness initial="300.00" />);
    await user.click(field());
    await user.keyboard("750");
    expect(stored()).toBe("750");
  });

  it("keeps the caret after the digit just typed when a dot appears before it", async () => {
    const user = userEvent.setup();
    render(<Harness initial="999.00" />);
    await user.click(field());
    await user.keyboard("1000");
    // Display is 1.000; insert a 5 after the first digit: 1|.000 -> 15|.000
    (field() as HTMLInputElement).setSelectionRange(1, 1);
    await user.keyboard("5");
    expect(field()).toHaveValue("15.000");
    expect((field() as HTMLInputElement).selectionStart).toBe(2);
  });

  it("reads a pasted API amount as an amount, not as thousands", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(field());
    await user.paste("5000.50");
    expect(field()).toHaveValue("5.000,50");
    expect(stored()).toBe("5000.50");
  });

  it("becomes 0,00 when emptied, unless an empty amount is allowed", async () => {
    const user = userEvent.setup();
    const first = render(<Harness initial="500.00" />);
    await user.clear(field());
    await user.tab();
    expect(field()).toHaveValue("0,00");
    expect(stored()).toBe("0.00");
    first.unmount();

    render(<Harness initial="500.00" allowEmpty />);
    await user.clear(field());
    await user.tab();
    expect(field()).toHaveValue("");
    expect(stored()).toBe("(kosong)");
  });

  it("follows a value that the form sets from outside", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Isi dari luar" }));
    expect(field()).toHaveValue("1.500,00");
  });
});
