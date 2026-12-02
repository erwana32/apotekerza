import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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

describe("PermissionChecklist sections and box", () => {
  const mixed = ["finance.journal.post", "identity.user.read", "identity.user.write"];

  it("puts the note and the sections in one box", () => {
    const { container } = render(
      <PermissionChecklist permissions={mixed} value={[]} onChange={vi.fn()} intro="Centang izin untuk grup ini." />,
    );
    const box = container.firstElementChild as HTMLElement;
    expect(within(box).getByText("Centang izin untuk grup ini.")).toBeInTheDocument();
    expect(within(box).getByRole("button", { name: /finance/ })).toBeInTheDocument();
    expect(within(box).getByRole("button", { name: /identity/ })).toBeInTheDocument();
  });

  it("opens and closes each module, with every module open at first", async () => {
    const user = userEvent.setup();
    render(<PermissionChecklist permissions={mixed} value={[]} onChange={vi.fn()} />);

    const identity = screen.getByRole("button", { name: /identity/ });
    expect(identity).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("checkbox", { name: /identity\.user\.read/ })).toBeInTheDocument();

    await user.click(identity);
    expect(identity).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("checkbox", { name: /identity\.user\.read/ })).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /finance\.journal\.post/ })).toBeInTheDocument();

    await user.click(identity);
    expect(screen.getByRole("checkbox", { name: /identity\.user\.read/ })).toBeInTheDocument();
  });

  it("closes and opens every module at once", async () => {
    const user = userEvent.setup();
    render(<PermissionChecklist permissions={mixed} value={[]} onChange={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "Tutup semua" }));
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Buka semua" }));
    expect(screen.getAllByRole("checkbox")).toHaveLength(3);
  });

  it("counts the granted permissions and marks a granted high-privilege one even when closed", async () => {
    const user = userEvent.setup();
    render(
      <PermissionChecklist
        permissions={mixed}
        value={["identity.user.read", "identity.user.write"]}
        onChange={vi.fn()}
      />,
    );

    const identity = screen.getByRole("button", { name: /identity/ });
    expect(identity).toHaveTextContent("2 dari 2 diberikan");
    expect(screen.getByRole("button", { name: /finance/ })).toHaveTextContent("0 dari 1 diberikan");

    await user.click(identity);
    expect(within(identity).getByText("Hak tinggi")).toBeInTheDocument();
    expect(within(screen.getByRole("button", { name: /finance/ })).queryByText("Hak tinggi")).not.toBeInTheDocument();
  });

  it("keeps each warning to one short sentence", () => {
    for (const text of Object.values(PERMISSION_WARNINGS)) {
      expect(text.length).toBeLessThanOrEqual(70);
      expect(text).not.toMatch(/^Hak tinggi/);
    }
  });
});

