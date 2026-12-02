import { useNavigate, useParams } from "react-router-dom";

import { PATHS } from "@/paths";
import { PageError } from "@/shared/components/PageError";
import { PageLoading } from "@/shared/components/PageLoading";
import { PageHeader } from "@/shared/components/PageHeader";
import { RecordMeta } from "@/shared/components/RecordMeta";
import { messageForCode } from "@/shared/errorMessages";
import { flash } from "@/shared/list/flashState";
import { HistoryPanel } from "@/shared/history/HistoryPanel";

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
    return (
      <PageError
        title="Ubah aturan pajak"
        back={{ to: PATHS.masterdata.taxRules.list, label: "Aturan pajak" }}
        message={messageForCode("TAX_RULE_NOT_FOUND")}
      />
    );
  }
  if (query.isLoading) {
    return (
    <PageLoading
      title="Ubah aturan pajak"
      back={{ to: PATHS.masterdata.taxRules.list, label: "Aturan pajak" }}
      label="Memuat aturan pajak…"
    />
  );
  }
  if (query.isError) {
    return (
      <PageError
        title="Ubah aturan pajak"
        back={{ to: PATHS.masterdata.taxRules.list, label: "Aturan pajak" }}
        error={query.error}
        onRetry={() => void query.refetch()}
      />
    );
  }
  const data = query.data;
  if (!data) {
    return (
    <PageLoading
      title="Ubah aturan pajak"
      back={{ to: PATHS.masterdata.taxRules.list, label: "Aturan pajak" }}
      label="Memuat aturan pajak…"
    />
  );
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
        meta={
          <RecordMeta
            createdAt={data.createdAt}
            updatedAt={data.updatedAt}
            createdBy={data.createdBy}
            updatedBy={data.updatedBy}
          />
        }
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
