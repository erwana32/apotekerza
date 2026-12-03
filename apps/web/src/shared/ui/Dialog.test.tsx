import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { Dialog } from "./Dialog";

function Harness({ busy = false, onClose = () => undefined }: { busy?: boolean; onClose?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Buka</button>
      <Dialog
        open={open}
        title="Atur ulang"
        busy={busy}
        onClose={() => {
          onClose();
          setOpen(false);
        }}
      >
        <input aria-label="Kata sandi" />
        <button>Simpan</button>
      </Dialog>
    </>
  );
}

describe("Dialog", () => {
  it("moves focus in, keeps it inside with Tab, and returns it to the opener on Escape", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const opener = screen.getByRole("button", { name: "Buka" });
    await user.click(opener);

    expect(screen.getByLabelText("Kata sandi")).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Simpan" })).toHaveFocus();
    await user.tab();
    expect(screen.getByLabelText("Kata sandi")).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole("button", { name: "Simpan" })).toHaveFocus();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it("is named by its title", async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole("button", { name: "Buka" }));
    expect(screen.getByRole("dialog", { name: "Atur ulang" })).toBeInTheDocument();
  });

  it("does not close on Escape or the backdrop while busy", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Harness busy onClose={onClose} />);
    await user.click(screen.getByRole("button", { name: "Buka" }));

    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("dialog").parentElement as HTMLElement);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("closes on a full click of the backdrop but not when a press starts inside the box", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    await user.click(screen.getByRole("button", { name: "Buka" }));
    const backdrop = screen.getByRole("dialog").parentElement as HTMLElement;

    // Press inside the box, release on the backdrop (selecting text and overshooting).
    await user.pointer([{ keys: "[MouseLeft>]", target: screen.getByLabelText("Kata sandi") }, { target: backdrop }, { keys: "[/MouseLeft]" }]);
    expect(onClose).not.toHaveBeenCalled();

    await user.click(backdrop);
    expect(onClose).toHaveBeenCalledOnce();
  });
});
