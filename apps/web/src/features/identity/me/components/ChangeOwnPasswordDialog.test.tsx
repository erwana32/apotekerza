import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/shared/apiClient";

import { ChangeOwnPasswordDialog } from "./ChangeOwnPasswordDialog";

const hook = vi.hoisted(() => ({ mutateAsync: vi.fn() }));
vi.mock("../hooks/useChangeOwnPassword", () => ({
  useChangeOwnPassword: () => ({ mutateAsync: hook.mutateAsync }),
}));

async function fill(user: ReturnType<typeof userEvent.setup>, current: string, next: string, confirm: string) {
  await user.type(screen.getByLabelText("Kata sandi saat ini"), current);
  await user.type(screen.getByLabelText("Kata sandi baru"), next);
  await user.type(screen.getByLabelText("Konfirmasi kata sandi baru"), confirm);
  await user.click(screen.getByRole("button", { name: "Simpan kata sandi" }));
}

describe("ChangeOwnPasswordDialog", () => {
  beforeEach(() => {
    hook.mutateAsync = vi.fn().mockResolvedValue(undefined);
  });

  it("is a dialog with the three fields, Batal, and Simpan", () => {
    render(<ChangeOwnPasswordDialog open onClose={vi.fn()} />);
    expect(screen.getByRole("dialog", { name: "Ubah kata sandi" })).toBeInTheDocument();
    expect(screen.getByLabelText("Kata sandi saat ini")).toHaveFocus();
    expect(screen.getByRole("button", { name: "Batal" })).toBeInTheDocument();
  });

  it("shows a wrong current password next to the field, not as a session problem", async () => {
    const user = userEvent.setup();
    hook.mutateAsync = vi.fn().mockRejectedValue(new ApiError("INVALID_CREDENTIALS", 401));
    render(<ChangeOwnPasswordDialog open onClose={vi.fn()} />);

    await fill(user, "salah-sekali", "rahasia123", "rahasia123");

    expect(await screen.findByText("Kata sandi saat ini salah.")).toBeInTheDocument();
    expect(screen.getByLabelText("Kata sandi saat ini")).toHaveAttribute("aria-describedby", "current-password-error");
    expect(screen.queryByText(/Sesi Anda sudah berakhir/)).not.toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("refuses a confirmation that does not match, without calling the API", async () => {
    const user = userEvent.setup();
    render(<ChangeOwnPasswordDialog open onClose={vi.fn()} />);

    await fill(user, "rahasia123", "rahasia456", "rahasia457");

    expect(await screen.findByText("Konfirmasi kata sandi tidak cocok.")).toBeInTheDocument();
    expect(hook.mutateAsync).not.toHaveBeenCalled();
  });

  it("changes the password, says other devices were signed out, and closes with Selesai", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
        render(<ChangeOwnPasswordDialog open onClose={onClose} />);

    await fill(user, "rahasia123", "rahasia456", "rahasia456");

    expect(hook.mutateAsync).toHaveBeenCalledWith({ currentPassword: "rahasia123", newPassword: "rahasia456" });
    expect(
      await screen.findByText(/Perangkat lain telah dikeluarkan dan peramban ini tetap masuk\./),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Selesai" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("closes with Batal and with Escape", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<ChangeOwnPasswordDialog open onClose={onClose} />);
    await user.click(screen.getByRole("button", { name: "Batal" }));
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
