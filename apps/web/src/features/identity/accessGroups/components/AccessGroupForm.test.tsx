import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { PERMISSION_WARNINGS } from "../permissionWarnings";

import { AccessGroupForm } from "./AccessGroupForm";

const permissions = [
  "identity.user.read",
  "identity.user.write",
  "identity.group.write",
];

describe("AccessGroupForm", () => {
  it("shows the confirmation hint when a high-privilege permission is ticked, hides it when unticked, and still saves", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);

    render(
      <AccessGroupForm mode="create" permissions={permissions} onSubmit={onSubmit} />,
    );

    await user.type(screen.getByLabelText("Nama grup"), "Kasir");

    const highPrivilege = screen.getByRole("checkbox", { name: /identity\.user\.write/ });
    await user.click(highPrivilege);

    expect(
      await screen.findByText(
        "Grup ini memberi hak setara Administrator: identity.user.write.",
      ),
    ).toBeInTheDocument();

    await user.click(highPrivilege);

    expect(
      screen.queryByText(/Grup ini memberi hak setara Administrator/),
    ).not.toBeInTheDocument();

    await user.click(highPrivilege);
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      name: "Kasir",
      permissions: expect.arrayContaining(["identity.user.write"]),
    });
  });

  it("does not show the hint on load for a group that already holds a high-privilege permission", () => {
    render(
      <AccessGroupForm
        mode="edit"
        permissions={permissions}
        defaultValues={{
          name: "Kasir",
          isActive: true,
          permissions: ["identity.user.write"],
        }}
        onSubmit={vi.fn()}
      />,
    );

    expect(
      screen.queryByText(/Grup ini memberi hak setara Administrator/),
    ).not.toBeInTheDocument();
  });

  it("shows the built-in Administrator group read-only, with the warnings and no editable checkbox", () => {
    render(
      <AccessGroupForm
        mode="edit"
        readOnly
        permissions={permissions}
        defaultValues={{
          name: "Administrator",
          isActive: true,
          permissions,
        }}
      />,
    );

    expect(screen.getByText(PERMISSION_WARNINGS["identity.user.write"])).toBeInTheDocument();
    expect(screen.getByText(PERMISSION_WARNINGS["identity.group.write"])).toBeInTheDocument();
    expect(screen.getByText(/Grup Administrator bawaan tidak dapat diubah/)).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Simpan" })).not.toBeInTheDocument();
  });
});
