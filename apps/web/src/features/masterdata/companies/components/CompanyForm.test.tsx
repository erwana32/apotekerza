import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ApiError } from "@/shared/apiClient";
import { messageForCode } from "@/shared/errorMessages";

import type { CompanyFormValues } from "../schemas/companyFormSchema";

import { CompanyForm } from "./CompanyForm";

const defaultValues: CompanyFormValues = {
  name: "Apotek Erza",
  licenceNumber: "SIA-001",
  pharmacistInCharge: "Apoteker Contoh",
  pharmacistSipaNumber: "SIPA-001",
  pharmacistStraNumber: "STRA-001",
  address: "Jalan Contoh 1",
  phone: "021-0000000",
  email: "apotek@example.test",
  isActive: true,
};

function renderForm(onSubmit = vi.fn().mockResolvedValue(undefined)) {
  render(<CompanyForm defaultValues={defaultValues} onSubmit={onSubmit} />);
  return onSubmit;
}

describe("CompanyForm", () => {
  it("submits the pharmacy identity without a branch field", async () => {
    const user = userEvent.setup();
    const onSubmit = renderForm();

    await user.clear(screen.getByLabelText("SIA (surat izin apotek)"));
    await user.type(screen.getByLabelText("SIA (surat izin apotek)"), "SIA-002");
    await user.click(screen.getByRole("button", { name: "Simpan perubahan" }));

    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      name: "Apotek Erza",
      licenceNumber: "SIA-002",
      pharmacistInCharge: "Apoteker Contoh",
      pharmacistSipaNumber: "SIPA-001",
      pharmacistStraNumber: "STRA-001",
      isActive: true,
    });
    expect(screen.queryByLabelText(/Cabang|parentId/)).not.toBeInTheDocument();
  });

  it("places LICENCE_NUMBER_TAKEN next to the SIA field", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockRejectedValue(new ApiError("LICENCE_NUMBER_TAKEN", 409));
    renderForm(onSubmit);

    await user.click(screen.getByRole("button", { name: "Simpan perubahan" }));

    const message = messageForCode("LICENCE_NUMBER_TAKEN");
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByLabelText("SIA (surat izin apotek)")).toHaveAttribute(
      "aria-describedby",
      "company-sia-error",
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("requires a name", async () => {
    const user = userEvent.setup();
    const onSubmit = renderForm();

    await user.clear(screen.getByLabelText("Nama apotek"));
    await user.click(screen.getByRole("button", { name: "Simpan perubahan" }));

    expect(await screen.findByText("Nama apotek wajib diisi.")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe("CompanyForm review fixes", () => {
  it("never fails silently: a server error for an APJ field shows at the top", async () => {
    const user = userEvent.setup();
    const onSubmit = vi
      .fn()
      .mockRejectedValue(new ApiError("VALIDATION_FAILED", 422, { field: "pharmacistSipaNumber" }));
    render(<CompanyForm defaultValues={defaultValues} onSubmit={onSubmit} />);

    await user.click(screen.getByRole("button", { name: "Simpan perubahan" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Nomor SIPA tidak valid.");
  });
});
