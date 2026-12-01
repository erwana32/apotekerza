import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ApiError } from "@/shared/apiClient";
import { messageForCode } from "@/shared/errorMessages";

import {
  defaultCreateUserFormValues,
  type UserFormValues,
} from "../schemas/userFormSchema";

import { UserForm } from "./UserForm";

const groups = [
  { id: "01a230ac-0000-7000-8000-0000000000a1", name: "Kasir" },
  { id: "01a230ac-0000-7000-8000-0000000000a2", name: "Administrator", isBuiltin: true },
];

const editDefaults: UserFormValues = {
  username: "admin",
  displayName: "Administrator",
  password: "",
  confirmPassword: "",
  isActive: true,
  groupIds: [groups[1].id],
};

function renderCreate(onSubmit = vi.fn().mockResolvedValue(undefined)) {
  render(
    <UserForm
      mode="create"
      groups={groups}
      defaultValues={defaultCreateUserFormValues}
      onSubmit={onSubmit}
    />,
  );
  return onSubmit;
}

describe("UserForm create", () => {
  it("shows the username rule in Indonesian when the username does not match it", async () => {
    const user = userEvent.setup();
    const onSubmit = renderCreate();

    const username = screen.getByLabelText("Nama pengguna");
    expect(username).toHaveAttribute("aria-describedby", "user-username-hint");

    await user.type(username, "Kasir Satu");
    await user.type(screen.getByLabelText("Nama tampilan"), "Kasir Satu");
    await user.type(screen.getByLabelText("Kata sandi"), "rahasia123");
    await user.type(screen.getByLabelText("Konfirmasi kata sandi"), "rahasia123");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    expect(await screen.findByText(/Gunakan 3–64 karakter/)).toBeInTheDocument();
    expect(username).toHaveAttribute("aria-describedby", "user-username-error");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("refuses a confirmation that does not match the password", async () => {
    const user = userEvent.setup();
    const onSubmit = renderCreate();

    await user.type(screen.getByLabelText("Nama pengguna"), "kasir.satu");
    await user.type(screen.getByLabelText("Nama tampilan"), "Kasir Satu");
    await user.type(screen.getByLabelText("Kata sandi"), "rahasia123");
    await user.type(screen.getByLabelText("Konfirmasi kata sandi"), "rahasia124");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    expect(await screen.findByText("Konfirmasi kata sandi tidak cocok.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("places USERNAME_TAKEN next to the username field, not in the banner", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockRejectedValue(new ApiError("USERNAME_TAKEN", 409));
    render(
      <UserForm
        mode="create"
        groups={groups}
        defaultValues={defaultCreateUserFormValues}
        onSubmit={onSubmit}
      />,
    );

    await user.type(screen.getByLabelText("Nama pengguna"), "kasir.satu");
    await user.type(screen.getByLabelText("Nama tampilan"), "Kasir Satu");
    await user.type(screen.getByLabelText("Kata sandi"), "rahasia123");
    await user.type(screen.getByLabelText("Konfirmasi kata sandi"), "rahasia123");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    const message = messageForCode("USERNAME_TAKEN");
    expect(await screen.findByText(message)).toBeInTheDocument();

    const username = screen.getByLabelText("Nama pengguna");
    expect(username).toHaveAttribute("aria-describedby", "user-username-error");
    expect(document.getElementById("user-username-error")).toHaveTextContent(message);
    // The banner is reserved for errors that belong to no single field.
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("UserForm edit", () => {
  it("has no password field: a password is only replaced through reset", () => {
    render(
      <UserForm mode="edit" groups={groups} defaultValues={editDefaults} onSubmit={vi.fn()} />,
    );

    expect(screen.queryByLabelText("Kata sandi")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Konfirmasi kata sandi")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Aktif")).toBeChecked();
    expect(screen.getByLabelText(/Administrator \(bawaan\)/)).toBeChecked();
  });

  it("shows LAST_ADMINISTRATOR as a banner in Indonesian", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockRejectedValue(new ApiError("LAST_ADMINISTRATOR", 409));
    render(
      <UserForm mode="edit" groups={groups} defaultValues={editDefaults} onSubmit={onSubmit} />,
    );

    await user.click(screen.getByRole("button", { name: "Simpan perubahan" }));

    const banner = await screen.findByRole("alert");
    expect(banner).toHaveTextContent(messageForCode("LAST_ADMINISTRATOR"));
  });
});
