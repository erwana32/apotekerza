import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ApiError } from "@/shared/apiClient";

import { ChangeOwnPasswordForm } from "./ChangeOwnPasswordForm";

describe("ChangeOwnPasswordForm", () => {
  it("shows a wrong current password next to the field, not as a session problem", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockRejectedValue(new ApiError("INVALID_CREDENTIALS", 401));
    render(<ChangeOwnPasswordForm onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText("Kata sandi saat ini"), "salah-sekali");
    await user.type(screen.getByLabelText("Kata sandi baru"), "rahasia123");
    await user.type(screen.getByLabelText("Konfirmasi kata sandi baru"), "rahasia123");
    await user.click(screen.getByRole("button", { name: "Simpan kata sandi baru" }));

    const current = screen.getByLabelText("Kata sandi saat ini");
    expect(await screen.findByText("Kata sandi saat ini salah.")).toBeInTheDocument();
    expect(current).toHaveAttribute("aria-describedby", "current-password-error");
    expect(screen.queryByText(/Sesi Anda sudah berakhir/)).not.toBeInTheDocument();
  });

  it("refuses a confirmation that does not match", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<ChangeOwnPasswordForm onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText("Kata sandi saat ini"), "rahasia123");
    await user.type(screen.getByLabelText("Kata sandi baru"), "rahasia456");
    await user.type(screen.getByLabelText("Konfirmasi kata sandi baru"), "rahasia457");
    await user.click(screen.getByRole("button", { name: "Simpan kata sandi baru" }));

    expect(await screen.findByText("Konfirmasi kata sandi tidak cocok.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("says other devices were signed out and this browser stays signed in", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<ChangeOwnPasswordForm onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText("Kata sandi saat ini"), "rahasia123");
    await user.type(screen.getByLabelText("Kata sandi baru"), "rahasia456");
    await user.type(screen.getByLabelText("Konfirmasi kata sandi baru"), "rahasia456");
    await user.click(screen.getByRole("button", { name: "Simpan kata sandi baru" }));

    expect(onSubmit).toHaveBeenCalledWith({
      currentPassword: "rahasia123",
      newPassword: "rahasia456",
      confirmPassword: "rahasia456",
    });
    expect(
      await screen.findByText(/Perangkat lain telah dikeluarkan dan peramban ini tetap masuk\./),
    ).toBeInTheDocument();
    // The fields are cleared so a second change does not resend the old value.
    expect(screen.getByLabelText("Kata sandi saat ini")).toHaveValue("");
  });
});
