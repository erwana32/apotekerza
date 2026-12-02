import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ApiError } from "@/shared/apiClient";
import { messageForCode } from "@/shared/errorMessages";

import { defaultTaxRuleFormValues } from "../schemas/taxRuleFormSchema";

import { TaxRuleForm } from "./TaxRuleForm";

function renderCreate(onSubmit = vi.fn().mockResolvedValue(undefined)) {
  render(
    <TaxRuleForm mode="create" defaultValues={defaultTaxRuleFormValues} onSubmit={onSubmit} />,
  );
  return onSubmit;
}

describe("TaxRuleForm", () => {
  it("keeps the rate a decimal string and submits it unchanged", async () => {
    const user = userEvent.setup();
    const onSubmit = renderCreate();

    await user.type(screen.getByLabelText("Nama aturan pajak"), "PPN 11%");
    await user.type(screen.getByLabelText("Tarif (%)"), "11.00");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    expect(onSubmit).toHaveBeenCalledWith({ name: "PPN 11%", ratePercent: "11.00", isActive: true });
  });

  it("rejects a rate above 100 and shows the message next to the rate field", async () => {
    const user = userEvent.setup();
    const onSubmit = renderCreate();

    await user.type(screen.getByLabelText("Nama aturan pajak"), "PPN 101%");
    await user.type(screen.getByLabelText("Tarif (%)"), "101");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    expect(await screen.findByText("Tarif tidak boleh lebih dari 100%.")).toBeInTheDocument();
    expect(screen.getByLabelText("Tarif (%)")).toHaveAttribute("aria-describedby", "tax-rule-rate-error");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("rejects a decimal comma and keeps the dot hint next to the field", async () => {
    const user = userEvent.setup();
    renderCreate();

    await user.type(screen.getByLabelText("Nama aturan pajak"), "PPN 11%");
    await user.type(screen.getByLabelText("Tarif (%)"), "11,5");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    expect(await screen.findByText(/maksimal dua desimal dengan titik/)).toBeInTheDocument();
  });

  it("places TAX_RULE_NAME_TAKEN next to the name field, not in the banner", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockRejectedValue(new ApiError("TAX_RULE_NAME_TAKEN", 409));
    render(
      <TaxRuleForm mode="create" defaultValues={defaultTaxRuleFormValues} onSubmit={onSubmit} />,
    );

    await user.type(screen.getByLabelText("Nama aturan pajak"), "PPN 11%");
    await user.type(screen.getByLabelText("Tarif (%)"), "11.00");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    const message = messageForCode("TAX_RULE_NAME_TAKEN");
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByLabelText("Nama aturan pajak")).toHaveAttribute(
      "aria-describedby",
      "tax-rule-name-error",
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("is read-only with no save button on the detail page", () => {
    render(
      <TaxRuleForm
        mode="edit"
        readOnly
        defaultValues={{ name: "PPN 11%", ratePercent: "11.00", isActive: true }}
      />,
    );

    expect(screen.getByLabelText("Nama aturan pajak")).toBeDisabled();
    expect(screen.getByLabelText("Tarif (%)")).toBeDisabled();
    expect(screen.getByLabelText("Aktif")).toBeDisabled();
    expect(screen.queryByRole("button", { name: /Simpan/ })).not.toBeInTheDocument();
  });
});

describe("TaxRuleForm review fixes", () => {
  it("never fails silently: a server error for the active switch shows at the top", async () => {
    const user = userEvent.setup();
    const onSubmit = vi
      .fn()
      .mockRejectedValue(new ApiError("VALIDATION_FAILED", 422, { field: "isActive" }));
    renderCreate(onSubmit);

    await user.type(screen.getByLabelText("Nama aturan pajak"), "PPN 11%");
    await user.type(screen.getByLabelText("Tarif (%)"), "11");
    await user.click(screen.getByRole("button", { name: "Simpan" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Status aturan pajak tidak valid.");
  });
});
