import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import {
  ResetUserPasswordDialog,
  type ResetUserPasswordDialogProps,
} from "./ResetUserPasswordDialog";

function renderDialog(overrides: Partial<ResetUserPasswordDialogProps> = {}) {
  const onClose = vi.fn();
  const onReset = vi.fn().mockResolvedValue(undefined);
  render(
    <ResetUserPasswordDialog
      open
      username="kasir.satu"
      isSelf={false}
      onClose={onClose}
      onReset={onReset}
      {...overrides}
    />,
  );
  return { onClose, onReset };
}

describe("ResetUserPasswordDialog", () => {
  it("warns that the Administrator's own session ends when resetting their own password", () => {
    renderDialog({ isSelf: true });

    expect(
      screen.getByText(/Sesi Anda saat ini akan berakhir dan Anda harus masuk kembali\./),
    ).toBeInTheDocument();
  });

  it("says every session of another user ends", () => {
    renderDialog();

    expect(
      screen.getByText("Semua sesi pengguna ini akan diakhiri setelah kata sandi diatur ulang."),
    ).toBeInTheDocument();
  });

  it("refuses a confirmation that does not match, without calling the API", async () => {
    const user = userEvent.setup();
    const { onReset } = renderDialog();

    await user.type(screen.getByLabelText("Kata sandi baru"), "rahasia123");
    await user.type(screen.getByLabelText("Konfirmasi kata sandi baru"), "rahasia124");
    await user.click(screen.getByRole("button", { name: "Atur ulang kata sandi" }));

    expect(await screen.findByText("Konfirmasi kata sandi tidak cocok.")).toBeInTheDocument();
    expect(onReset).not.toHaveBeenCalled();
  });

  it("sends the new password and closes on success", async () => {
    const user = userEvent.setup();
    const { onClose, onReset } = renderDialog();

    await user.type(screen.getByLabelText("Kata sandi baru"), "rahasia123");
    await user.type(screen.getByLabelText("Konfirmasi kata sandi baru"), "rahasia123");
    await user.click(screen.getByRole("button", { name: "Atur ulang kata sandi" }));

    expect(onReset).toHaveBeenCalledWith("rahasia123");
    expect(onClose).toHaveBeenCalled();
  });
});
