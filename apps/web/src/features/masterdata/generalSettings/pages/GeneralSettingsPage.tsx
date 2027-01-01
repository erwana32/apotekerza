import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { Controller, useForm, type Control } from "react-hook-form";

import { useAuth } from "@/shared/auth/AuthProvider";
import type { GeneralSettings } from "@/shared/api/types";
import { isApiError } from "@/shared/apiClient";
import { FormToolbar } from "@/shared/components/FormToolbar";
import { PageError } from "@/shared/components/PageError";
import { PageHeader } from "@/shared/components/PageHeader";
import { PageLoading } from "@/shared/components/PageLoading";
import { messageForError } from "@/shared/errorMessages";
import { HistoryPanel } from "@/shared/history/HistoryPanel";
import { EDIT_HISTORY_LIMIT } from "@/shared/history/historyLimits";
import { FlashNotice } from "@/shared/list/FlashNotice";
import { ListError } from "@/shared/list/ListError";
import { Alert } from "@/shared/ui/Alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/Card";
import { DataItem, DataList } from "@/shared/ui/DataList";
import { FieldError, FieldHint } from "@/shared/ui/FieldMessage";
import { IntegerInput } from "@/shared/ui/IntegerInput";
import { Label } from "@/shared/ui/Label";
import { Select } from "@/shared/ui/Select";
import { Spinner } from "@/shared/ui/Spinner";
import { useUnsavedChangesWarning } from "@/shared/useUnsavedChangesWarning";

import { useTaxRuleList } from "../../taxRules/hooks/useTaxRules";
import { useGeneralSettings, useUpdateGeneralSettings } from "../hooks/useGeneralSettings";
import {
  generalSettingsFormSchema,
  MONTHS_RANGE_MESSAGE,
  type GeneralSettingsFormValues,
} from "../schemas/generalSettingsFormSchema";

const TITLE = "Umum";
/** The two rules of "Peringatan Kadaluarsa": receiving stock and selling it. */
const RULES = [
  {
    block: "blockReceiptNearExpiry",
    months: "receiptMinExpiryMonths",
    label: "Cegah penerimaan stok hampir/sudah kadaluarsa",
    monthsLabel: "Minimal jarak ED",
  },
  {
    block: "blockSaleNearExpiry",
    months: "saleMinExpiryMonths",
    label: "Cegah penjualan stok hampir/sudah kadaluarsa",
    monthsLabel: "Minimal peringatan jarak ED",
  },
] as const;

const SECTION = "Peringatan Kadaluarsa";
const ALWAYS = "Stok yang sudah lewat ED selalu ditolak. Jika tidak dicentang, stok yang hampir kadaluarsa hanya diberi peringatan.";

function formValues(settings: GeneralSettings): GeneralSettingsFormValues {
  return {
    blockReceiptNearExpiry: settings.blockReceiptNearExpiry,
    receiptMinExpiryMonths: String(settings.receiptMinExpiryMonths),
    blockSaleNearExpiry: settings.blockSaleNearExpiry,
    saleMinExpiryMonths: String(settings.saleMinExpiryMonths),
    defaultTaxRuleId: settings.defaultTaxRuleId ?? "",
  };
}

/** GeneralSettingsPage is "Pengaturan > Umum" (ADR-0011): one company's own settings, not a list. */
export function GeneralSettingsPage() {
  const { user, hasPermission } = useAuth();
  const query = useGeneralSettings();

  if (query.isError) {
    return <PageError title={TITLE} error={query.error} onRetry={() => void query.refetch()} />;
  }
  if (!query.data) {
    return <PageLoading title={TITLE} label="Memuat pengaturan…" />;
  }
  return (
    <div className="space-y-6">
      <PageHeader title={TITLE} />
      {hasPermission("ms.setting.write") ? (
        <GeneralSettingsForm settings={query.data} />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>{SECTION}</CardTitle>
          </CardHeader>
          <CardContent>
            <DataList>
              {RULES.map((rule) => (
                <DataItem key={rule.block} label={rule.label}>
                  {query.data[rule.block] ? "Ya" : "Tidak"} · {rule.monthsLabel.toLowerCase()} {query.data[rule.months]} bulan
                </DataItem>
              ))}
            </DataList>
          </CardContent>
        </Card>
      )}
      {/* The history of the settings is one trail per company. */}
      {user && <HistoryPanel entity="general_settings" entityId={user.companyId} limit={EDIT_HISTORY_LIMIT} />}
    </div>
  );
}

function GeneralSettingsForm({ settings }: { settings: GeneralSettings }) {
  const update = useUpdateGeneralSettings();
  const taxes = useTaxRuleList();
  const activeRules = (taxes.data?.items ?? []).filter((rule) => rule.isActive);
  const [notice, setNotice] = useState("");
  const {
    control,
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<GeneralSettingsFormValues>({
    resolver: zodResolver(generalSettingsFormSchema),
    defaultValues: formValues(settings),
  });

  useUnsavedChangesWarning(isDirty && !isSubmitting);

  const submit = handleSubmit(async (values) => {
    setNotice("");
    try {
      const saved = await update.mutateAsync({
        blockReceiptNearExpiry: values.blockReceiptNearExpiry,
        receiptMinExpiryMonths: Number(values.receiptMinExpiryMonths),
        blockSaleNearExpiry: values.blockSaleNearExpiry,
        saleMinExpiryMonths: Number(values.saleMinExpiryMonths),
        // A rule that was deactivated since is no longer offered, and not kept.
        // Without the list (loading, failed, or no right to it) the saved value is sent back:
        // leaving it out would erase it.
        defaultTaxRuleId: taxes.data
          ? activeRules.find((rule) => rule.id === values.defaultTaxRuleId)?.id
          : values.defaultTaxRuleId || undefined,
      });
      reset(formValues(saved));
      setNotice("Pengaturan disimpan.");
    } catch (error) {
      const field = isApiError(error) ? error.details.field : undefined;
      if (field === "receiptMinExpiryMonths" || field === "saleMinExpiryMonths") {
        setError(field, { message: MONTHS_RANGE_MESSAGE });
        return;
      }
      setError("root", { message: messageForError(error) });
    }
  });

  return (
    <form onSubmit={submit} noValidate>
      <FormToolbar dirty={isDirty} pending={isSubmitting} onCancel={isDirty ? () => reset() : undefined} />
      {notice && <FlashNotice message={notice} onDismiss={() => setNotice("")} />}
      {errors.root?.message && <Alert className="mb-6">{errors.root.message}</Alert>}
      <Card>
        <CardHeader>
          <CardTitle>{SECTION}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          {RULES.map((rule) => (
            <div key={rule.block}>
              <label className="flex items-center gap-3 text-sm font-medium text-ink">
                <input type="checkbox" className="size-4 accent-brand-green-dark" {...register(rule.block)} />
                {rule.label}
              </label>
              <MonthsField
                name={rule.months}
                label={rule.monthsLabel}
                control={control}
                error={errors[rule.months]?.message}
              />
            </div>
          ))}
          <FieldHint>{ALWAYS}</FieldHint>
        </CardContent>
      </Card>
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Pajak</CardTitle>
        </CardHeader>
        <CardContent className="max-w-sm">
          {taxes.data ? (
            <Controller
              control={control}
              name="defaultTaxRuleId"
              render={({ field }) => (
                <>
                  <Label htmlFor="default-tax-rule">Pajak bawaan produk baru</Label>
                  <Select
                    id="default-tax-rule"
                    className="mt-1"
                    value={field.value}
                    onChange={(event) => field.onChange(event.target.value)}
                  >
                    <option value="">Tidak ada (pilih per produk)</option>
                    {activeRules.map((rule) => (
                      <option key={rule.id} value={rule.id}>
                        {rule.name}
                      </option>
                    ))}
                  </Select>
                </>
              )}
            />
          ) : taxes.isError ? (
            <ListError error={taxes.error} onRetry={() => void taxes.refetch()} />
          ) : (
            <Spinner label="Memuat aturan pajak…" />
          )}
          <FieldHint>Terpilih otomatis saat menambah produk. Produk lama tidak diubah.</FieldHint>
        </CardContent>
      </Card>
    </form>
  );
}

function MonthsField({
  name,
  label,
  control,
  error,
}: {
  name: "receiptMinExpiryMonths" | "saleMinExpiryMonths";
  label: string;
  control: Control<GeneralSettingsFormValues>;
  error?: string;
}) {
  return (
    <div className="mt-2 ml-7 max-w-xs">
      <Label htmlFor={name}>{label}</Label>
      <Controller
        control={control}
        name={name}
        render={({ field }) => (
          <IntegerInput
            id={name}
            className="mt-1"
            suffix="bulan"
            invalid={Boolean(error)}
            aria-describedby={error ? `${name}-error` : undefined}
            value={field.value}
            onValueChange={field.onChange}
            onBlur={field.onBlur}
          />
        )}
      />
      {error && <FieldError id={`${name}-error`}>{error}</FieldError>}
    </div>
  );
}
