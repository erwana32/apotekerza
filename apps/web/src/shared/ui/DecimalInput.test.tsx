import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import { PercentInput } from "./PercentInput";
import { QuantityInput } from "./QuantityInput";

function Quantity({ initial = "" }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <QuantityInput aria-label="Jumlah" value={value} onValueChange={setValue} allowEmpty />
      <p data-testid="value">{value === "" ? "(kosong)" : value}</p>
    </>
  );
}

function Percent({ initial = "" }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <PercentInput aria-label="Tarif" value={value} onValueChange={setValue} />
      <p data-testid="value">{value === "" ? "(kosong)" : value}</p>
    </>
  );
}

const stored = () => screen.getByTestId("value").textContent;

describe("QuantityInput", () => {
  it("shows a stored API quantity without the zeros it does not need", () => {
    render(<Quantity initial="5.0000" />);
    expect(screen.getByLabelText("Jumlah")).toHaveValue("5");
    expect(stored()).toBe("5.0000");
  });

  it("shows 20.0000 as 20 and 1250.5000 as 1.250,5", () => {
    const { unmount } = render(<Quantity initial="20.0000" />);
    expect(screen.getByLabelText("Jumlah")).toHaveValue("20");
    unmount();
    render(<Quantity initial="1250.5000" />);
    expect(screen.getByLabelText("Jumlah")).toHaveValue("1.250,5");
  });

  it("takes the comma as the decimal mark, groups thousands, and keeps four decimals", async () => {
    const user = userEvent.setup();
    render(<Quantity />);
    await user.type(screen.getByLabelText("Jumlah"), "1250,12345");
    expect(screen.getByLabelText("Jumlah")).toHaveValue("1.250,1234");
    expect(stored()).toBe("1250.1234");
  });

  it("reads a typed dot as the thousands mark, never as a decimal", async () => {
    const user = userEvent.setup();
    render(<Quantity />);
    await user.type(screen.getByLabelText("Jumlah"), "5.000");
    expect(screen.getByLabelText("Jumlah")).toHaveValue("5.000");
    expect(stored()).toBe("5000");
  });

  it("keeps the stored value untouched when the field is only entered and left", async () => {
    const user = userEvent.setup();
    render(<Quantity initial="5.0000" />);
    await user.click(screen.getByLabelText("Jumlah"));
    await user.tab();
    expect(stored()).toBe("5.0000");
    expect(screen.getByLabelText("Jumlah")).toHaveValue("5");
  });

  it("stays empty when emptied, because an empty quantity means no minimum", async () => {
    const user = userEvent.setup();
    render(<Quantity initial="5.0000" />);
    await user.clear(screen.getByLabelText("Jumlah"));
    await user.tab();
    expect(stored()).toBe("(kosong)");
  });

  it("reads a pasted API quantity as a quantity, but 5.000 as five thousand", async () => {
    const user = userEvent.setup();
    render(<Quantity />);
    await user.click(screen.getByLabelText("Jumlah"));
    await user.paste("5.0000");
    expect(stored()).toBe("5.0000");
    expect(screen.getByLabelText("Jumlah")).toHaveValue("5");
    await user.clear(screen.getByLabelText("Jumlah"));
    await user.paste("5.000");
    expect(stored()).toBe("5000");
  });
});

describe("PercentInput", () => {
  it("shows 11.00 as 11 and takes 11,5 as 11.5", async () => {
    const user = userEvent.setup();
    render(<Percent initial="11.00" />);
    expect(screen.getByLabelText("Tarif")).toHaveValue("11");
    await user.clear(screen.getByLabelText("Tarif"));
    await user.type(screen.getByLabelText("Tarif"), "11,555");
    expect(screen.getByLabelText("Tarif")).toHaveValue("11,55");
    expect(stored()).toBe("11.55");
  });
});
