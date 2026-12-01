import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PERMISSION_WARNINGS } from "../permissionWarnings";

import { PermissionChecklist } from "./PermissionChecklist";

const permissions = [
  "identity.user.read",
  "identity.user.write",
  "identity.group.write",
];

describe("PermissionChecklist", () => {
  it("shows a warning for each Administrator-equivalent permission and none for an ordinary one", () => {
    render(
      <PermissionChecklist permissions={permissions} value={[]} onChange={vi.fn()} />,
    );

    expect(screen.getByText(PERMISSION_WARNINGS["identity.user.write"])).toBeInTheDocument();
    expect(screen.getByText(PERMISSION_WARNINGS["identity.group.write"])).toBeInTheDocument();
    expect(screen.getAllByText("Hak tinggi")).toHaveLength(2);

    const ordinary = screen.getByRole("checkbox", { name: /identity\.user\.read/ });
    expect(ordinary).not.toHaveAttribute("aria-describedby");
  });

  it("connects the warning to the checkbox with aria-describedby", () => {
    render(
      <PermissionChecklist permissions={permissions} value={[]} onChange={vi.fn()} />,
    );

    const checkbox = screen.getByRole("checkbox", { name: /identity\.user\.write/ });
    const describedBy = checkbox.getAttribute("aria-describedby");

    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy as string)).toHaveTextContent(
      PERMISSION_WARNINGS["identity.user.write"],
    );
  });

  it("renders no editable checkboxes in read-only mode", () => {
    render(
      <PermissionChecklist
        permissions={permissions}
        value={permissions}
        readOnly
      />,
    );

    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.getByText(PERMISSION_WARNINGS["identity.user.write"])).toBeInTheDocument();
    expect(screen.getByText(PERMISSION_WARNINGS["identity.group.write"])).toBeInTheDocument();
  });
});
