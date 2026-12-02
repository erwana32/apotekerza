import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ApiError } from "@/shared/apiClient";
import { messageForCode } from "@/shared/errorMessages";

import { defaultContactFormValues } from "../schemas/contactFormSchema";

import { ContactForm } from "./ContactForm";

function renderCreate(onSubmit = vi.fn().mockResolvedValue(undefined)) {
  render(<ContactForm mode="create" defaultValues={defaultContactFormValues} onSubmit={onSubmit} />);
  return onSubmit;
}

describe("ContactForm", () => {
  it("requires at least one role", async () => {
    const user = userEvent.setup();
    const onSubmit = renderCreate();

    await user.type(screen.getByLabelText("Nama kontak"), "Toko Sehat");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    expect(await screen.findByText("Pilih minimal satu peran: pemasok atau pelanggan.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("does not allow PBF without the supplier role", async () => {
    const user = userEvent.setup();
    const onSubmit = renderCreate();

    await user.type(screen.getByLabelText("Nama kontak"), "Apotek Sehat");
    await user.click(screen.getByLabelText("Pelanggan"));
    await user.click(screen.getByLabelText(/PBF/));
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    expect(await screen.findByText("PBF hanya dapat dipilih untuk pemasok.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("submits a supplier that is also a PBF", async () => {
    const user = userEvent.setup();
    const onSubmit = renderCreate();

    await user.type(screen.getByLabelText("Nama kontak"), "PBF Erza Farma");
    await user.click(screen.getByLabelText("Pemasok"));
    await user.click(screen.getByLabelText(/PBF/));
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      name: "PBF Erza Farma",
      isSupplier: true,
      isCustomer: false,
      isPbf: true,
      isActive: true,
    });
  });

  it("places a server field error next to its field, not in the banner", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockRejectedValue(
      new ApiError("VALIDATION_FAILED", 422, { field: "name", reason: "blank name" }),
    );
    render(<ContactForm mode="create" defaultValues={defaultContactFormValues} onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText("Nama kontak"), "Toko Sehat");
    await user.click(screen.getByLabelText("Pelanggan"));
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    expect(await screen.findByText("Nama kontak wajib diisi.")).toBeInTheDocument();
    expect(screen.getByLabelText("Nama kontak")).toHaveAttribute(
      "aria-describedby",
      "contact-name-error",
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("places an error without a field in the banner", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockRejectedValue(new ApiError("PERMISSION_DENIED", 403));
    render(<ContactForm mode="create" defaultValues={defaultContactFormValues} onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText("Nama kontak"), "Toko Sehat");
    await user.click(screen.getByLabelText("Pelanggan"));
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    const banner = await screen.findByRole("alert");
    expect(banner).toHaveTextContent(messageForCode("PERMISSION_DENIED"));
  });

  it("has no save button and disabled fields on the detail page", () => {
    render(
      <ContactForm
        mode="edit"
        readOnly
        defaultValues={{
          ...defaultContactFormValues,
          name: "Toko Sehat",
          isCustomer: true,
        }}
      />,
    );

    expect(screen.getByLabelText("Nama kontak")).toBeDisabled();
    expect(screen.getByLabelText("Pelanggan")).toBeDisabled();
    expect(screen.queryByRole("button", { name: /Simpan/ })).not.toBeInTheDocument();
  });
});

describe("ContactForm review fixes", () => {
  it("groups the roles under one legend instead of naming a single checkbox", () => {
    renderCreate();
    expect(screen.getByRole("group", { name: "Peran" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Pemasok" })).toBeInTheDocument();
  });

  it("never fails silently: a server error for a field without a message box shows at the top", async () => {
    const user = userEvent.setup();
    const onSubmit = vi
      .fn()
      .mockRejectedValue(new ApiError("VALIDATION_FAILED", 422, { field: "isActive" }));
    renderCreate(onSubmit);

    await user.type(screen.getByLabelText("Nama kontak"), "Toko Sehat");
    await user.click(screen.getByRole("checkbox", { name: "Pelanggan" }));
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Status kontak tidak valid.");
  });
});
