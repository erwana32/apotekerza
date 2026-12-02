import { useNavigate } from "react-router-dom";

import { PATHS } from "@/paths";
import { flash } from "@/shared/list/flashState";
import { PageHeader } from "@/shared/components/PageHeader";

import { TaxRuleForm } from "../components/TaxRuleForm";
import { useCreateTaxRule } from "../hooks/useTaxRules";
import { defaultTaxRuleFormValues } from "../schemas/taxRuleFormSchema";

/** TaxRuleCreatePage creates the first tax rule when none is seeded. */
export function TaxRuleCreatePage() {
  const navigate = useNavigate();
  const createTaxRule = useCreateTaxRule();

  return (
    <div>
      <PageHeader
        back={{ to: PATHS.masterdata.taxRules.list, label: "Aturan pajak" }}
        title="Aturan pajak baru"
        description="Tentukan nama dan tarif dalam persen. Aturan dipilih pada produk yang kena pajak."
      />
      <TaxRuleForm
        cancelTo={PATHS.masterdata.taxRules.list}
        mode="create"
        defaultValues={defaultTaxRuleFormValues}
        onSubmit={async (values) => {
          const rule = await createTaxRule.mutateAsync(values);
          navigate(PATHS.masterdata.taxRules.list, flash(`Aturan pajak "${rule.name}" disimpan.`));
        }}
      />
    </div>
  );
}
