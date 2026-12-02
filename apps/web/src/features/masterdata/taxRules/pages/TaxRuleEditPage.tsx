import { useNavigate, useParams } from "react-router-dom";

import { PATHS } from "@/paths";
import { PageHeader } from "@/shared/components/PageHeader";
import { messageForError } from "@/shared/errorMessages";
import { flash } from "@/shared/list/flashState";
import { HistoryPanel } from "@/shared/history/HistoryPanel";
import { Alert } from "@/shared/ui/Alert";
import { Spinner } from "@/shared/ui/Spinner";

import { TaxRuleForm } from "../components/TaxRuleForm";
import { useTaxRule, useUpdateTaxRule } from "../hooks/useTaxRules";
import type { TaxRuleFormValues } from "../schemas/taxRuleFormSchema";

/** TaxRuleEditPage replaces a rule; a rule is deactivated, never deleted. */
export function TaxRuleEditPage() {
  const { taxRuleId = "" } = useParams<{ taxRuleId: string }>();
  const navigate = useNavigate();
  const query = useTaxRule(taxRuleId);
  const updateTaxRule = useUpdateTaxRule(taxRuleId);

  if (!taxRuleId) {
    return <Alert>Aturan pajak tidak ditemukan.</Alert>;
  }
  if (query.isLoading) {
    return <Spinner label="Memuat aturan pajak…" />;
  }
  if (query.isError) {
    return <Alert>{messageForError(query.error)}</Alert>;
  }
  const data = query.data;
  if (!data) {
    return <Spinner label="Memuat aturan pajak…" />;
  }

  const defaultValues: TaxRuleFormValues = {
    name: data.name,
    ratePercent: data.ratePercent,
    isActive: data.isActive,
  };

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ to: PATHS.masterdata.taxRules.list, label: "Aturan pajak" }}
        title={`Ubah ${data.name}`}
        description="Tarif berlaku juga untuk produk yang sudah memakai aturan ini."
      />
      <TaxRuleForm
        cancelTo={PATHS.masterdata.taxRules.list}
        mode="edit"
        defaultValues={defaultValues}
        onSubmit={async (values) => {
          const rule = await updateTaxRule.mutateAsync(values);
          navigate(PATHS.masterdata.taxRules.list, flash(`Perubahan aturan pajak "${rule.name}" disimpan.`));
        }}
      />
      <HistoryPanel entity="tax_rule" entityId={data.id} />
    </div>
  );
}
