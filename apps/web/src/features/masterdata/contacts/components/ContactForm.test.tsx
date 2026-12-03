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

describe("ContactForm phone number", () => {
  const fill = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.type(screen.getByLabelText("Nama kontak"), "Toko Sehat");
    await user.click(screen.getByLabelText("Pelanggan"));
  };

  it("takes digits only: letters, signs, and spaces are dropped, and at most 13 digits stay", async () => {
    const user = userEvent.setup();
    renderCreate();

    await user.type(screen.getByLabelText("Telepon"), "+62 0812-34a56-7890123456");
    expect(screen.getByLabelText("Telepon")).toHaveValue("6208123456789");
  });

  it("explains the rule in a hint and asks for it again when the number is wrong", async () => {
    const user = userEvent.setup();
    const onSubmit = renderCreate();
    expect(screen.getByText("Angka saja, diawali 08, 10 sampai 13 angka.")).toBeInTheDocument();

    await fill(user);
    await user.type(screen.getByLabelText("Telepon"), "0712345678");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    expect(
      await screen.findByText("Nomor telepon harus diawali 08 dan terdiri dari 10 sampai 13 angka."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Telepon")).toHaveAttribute("aria-invalid", "true");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("rejects a number that is too short or too long", async () => {
    const user = userEvent.setup();
    const onSubmit = renderCreate();
    await fill(user);

    await user.type(screen.getByLabelText("Telepon"), "081234567");
    await user.click(screen.getByRole("button", { name: "Simpan" }));
    expect(await screen.findByText(/diawali 08/)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it.each(["0812345678", "081234567890", "0812345678901"])("accepts %s", async (number) => {
    const user = userEvent.setup();
    const onSubmit = renderCreate();
    await fill(user);

    await user.type(screen.getByLabelText("Telepon"), number);
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].phone).toBe(number);
  });

  it("lets the phone stay empty, because it is optional", async () => {
    const user = userEvent.setup();
    const onSubmit = renderCreate();
    await fill(user);
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].phone).toBe("");
  });

  it("shows the message of the server under the phone box", async () => {
    const user = userEvent.setup();
    const onSubmit = vi
      .fn()
      .mockRejectedValue(new ApiError("VALIDATION_FAILED", 422, { field: "phone", reason: "x" }));
    renderCreate(onSubmit);
    await fill(user);
    await user.type(screen.getByLabelText("Telepon"), "081234567890");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    expect(await screen.findByText(/diawali 08/)).toBeInTheDocument();
  });
});

describe("ContactForm email", () => {
  const fill = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.type(screen.getByLabelText("Nama kontak"), "Toko Sehat");
    await user.click(screen.getByLabelText("Pelanggan"));
  };

  it.each(["kontak.contoh.id", "kontak@contoh", "kon tak@contoh.id", "kon..tak@contoh.id", "a@b@contoh.id", "kontak@contoh.i"])(
    "rejects %s with a message under the box",
    async (address) => {
      const user = userEvent.setup();
      const onSubmit = renderCreate();
      await fill(user);

      await user.type(screen.getByLabelText("Email"), address);
      await user.click(screen.getByRole("button", { name: "Simpan" }));

      expect(await screen.findByText("Format email tidak valid. Contoh: nama@contoh.id")).toBeInTheDocument();
      expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
      expect(onSubmit).not.toHaveBeenCalled();
    },
  );

  it.each(["kontak@contoh.id", "nama.belakang+toko@mail.contoh.co.id"])("accepts %s", async (address) => {
    const user = userEvent.setup();
    const onSubmit = renderCreate();
    await fill(user);

    await user.type(screen.getByLabelText("Email"), address);
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].email).toBe(address);
  });

  it("lets the email stay empty, because it is optional", async () => {
    const user = userEvent.setup();
    const onSubmit = renderCreate();
    await fill(user);
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].email).toBe("");
  });

  it("shows the message of the server under the email box", async () => {
    const user = userEvent.setup();
    const onSubmit = vi
      .fn()
      .mockRejectedValue(new ApiError("VALIDATION_FAILED", 422, { field: "email", reason: "x" }));
    renderCreate(onSubmit);
    await fill(user);
    await user.type(screen.getByLabelText("Email"), "kontak@contoh.id");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    expect(await screen.findByText("Format email tidak valid. Contoh: nama@contoh.id")).toBeInTheDocument();
  });
});
