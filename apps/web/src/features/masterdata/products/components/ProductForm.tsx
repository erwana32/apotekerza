import { zodResolver } from "@hookform/resolvers/zod";
import { RefreshCw } from "lucide-react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { useEffect, useMemo, useRef, useState } from "react";

import { PATHS } from "@/paths";
import type { DrugClass, ProductCategory, Rack, TaxRule, Unit } from "@/shared/api/types";
import { isApiError } from "@/shared/apiClient";
import { messageForCode, messageForError } from "@/shared/errorMessages";
import { FormToolbar } from "@/shared/components/FormToolbar";
import { MasterDialog } from "@/shared/components/MasterDialog";
import { QuickAddButton } from "@/shared/components/QuickAddButton";
import { FormDraftDialog } from "@/shared/components/FormDraftDialog";
import { useFormDraft } from "@/shared/useFormDraft";
import { useUnsavedChangesWarning } from "@/shared/useUnsavedChangesWarning";
import { Alert } from "@/shared/ui/Alert";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/Card";
import { Input } from "@/shared/ui/Input";
import { Label } from "@/shared/ui/Label";
import { MoneyInput } from "@/shared/ui/MoneyInput";
import { MultiSelect } from "@/shared/ui/MultiSelect";
import { QuantityInput } from "@/shared/ui/QuantityInput";
import { Segmented } from "@/shared/ui/Segmented";
import { Switch } from "@/shared/ui/Switch";
import { Textarea } from "@/shared/ui/Textarea";
import { Select } from "@/shared/ui/Select";
import { TabList, TabPanel } from "@/shared/ui/Tabs";
import { FieldError, FieldHint } from "@/shared/ui/FieldMessage";
import { TextLink } from "@/shared/ui/TextLink";

import { generateSku } from "../generateSku";
import { searchProductCodes } from "../hooks/useProducts";
import type { ProductFormQuickAdd } from "../hooks/useProductFormMasters";
import { mergeOptions, type MasterOption } from "../productMasters";
import { UnitMarginTable } from "./UnitMarginTable";
import { PRODUCT_TABS, problemsByTab, type ProductTabId } from "../productFormTabs";
import { DRUG_CLASS_OPTIONS, PRODUCT_TYPE_OPTIONS } from "../productLabels";
import { CONTROLLED_DRUG_CLASSES, needsPrescriptionWarning } from "../prescription";
import { MAX_CATEGORIES } from "../schemas/productFormSchema";
import { PrescriptionWarning } from "./PrescriptionWarning";
import { resolveSkuCollision } from "../resolveSkuCollision";
import {
  productFormSchema,
  type ProductFormValues,
} from "../schemas/productFormSchema";

/** Jasa is decided but not built yet; it is shown dimmed so the row of types is complete. */
const SERVICE_OPTION = { value: "service", label: "Jasa (segera)", disabled: true, title: "Belum tersedia" } as const;

/** Indonesian messages for server errors that belong to one form field. */
const FIELD_MESSAGES: Record<string, string> = {
  code: "SKU tidak valid. Periksa isian ini.",
  name: "Nama produk wajib diisi.",
  productType: "Jenis produk tidak valid. Periksa isian ini.",
  drugClass: "Golongan obat tidak valid. Periksa isian ini.",
  requiresPrescription: "Pilihan resep tidak valid. Periksa isian ini.",
  referenceCostAmount: "Harga pokok acuan tidak valid. Periksa isian ini.",
  hetAmount: "HET tidak valid. Periksa isian ini.",
  minStock: "Stok minimum tidak valid. Periksa isian ini.",
  maxStock: "Stok maksimal tidak valid. Periksa isian ini.",
  buyPeriodDays: "Periode beli tidak valid. Periksa isian ini.",
  rackId: "Rak tidak valid. Pilih rak lain.",
};

export type ProductFormProps = {
  mode: "create" | "edit";
  readOnly?: boolean;
  /** Tax rules for the Pajak select; an empty selection means not taxable. */
  taxRules: TaxRule[];
  /**
   * Every entry of the category master and of the unit master, inactive ones
   * included: the form offers the active ones plus the ones the product already
   * has. The read-only detail passes only what the product itself carries.
   */
  categoryOptions: MasterOption[];
  unitOptions: MasterOption[];
  /** Every entry of the rack master, inactive ones included: the product keeps
   *  a rack it already has even if it was deactivated since. */
  rackOptions?: MasterOption[];
  /** The "+" next to a select; each call is present only when the user may write that master. */
  quickAdd?: ProductFormQuickAdd;
  defaultValues: ProductFormValues;
  onSubmit?: (values: ProductFormValues) => Promise<void> | void;
  /** Where "Batal" goes; without it the toolbar has no cancel button. */
  cancelTo?: string;
  /** Where a new product's unsaved input is kept in this browser; without it nothing is kept. */
  draftKey?: string;
};

/**
 * The product master form (docs/design-system.md, "Record layout of a master with many fields").
 * The identity a product is recognised by — type, name, SKU, drug class, categories and the
 * selling status — is always on screen; three tabs follow: Satuan & harga (a unit, its factor
 * and its price on one row), Pembelian & stok, and Detail. Every tab stays mounted, so a field
 * in a hidden tab is still saved and validated; a failed save opens the first tab that has an
 * error. The SKU generator runs on the create form only and never overwrites a code the user
 * typed.
 */
export function ProductForm({
  mode,
  readOnly = false,
  taxRules,
  categoryOptions,
  unitOptions,
  rackOptions = [],
  quickAdd,
  defaultValues,
  onSubmit,
  cancelTo,
  draftKey,
}: ProductFormProps) {
  const [smallestUnitLocked, setSmallestUnitLocked] = useState(false);
  const [searchingSku, setSearchingSku] = useState(false);
  const [autoGenerated, setAutoGenerated] = useState(false);
  const [tab, setTab] = useState<ProductTabId>("units");
  const [showMargin, setShowMargin] = useState(false);
  // The entry saved by a quick-add is selectable at once, before the master list is refreshed.
  const [addedCategories, setAddedCategories] = useState<MasterOption[]>([]);
  const [addedUnits, setAddedUnits] = useState<MasterOption[]>([]);
  const [addedRacks, setAddedRacks] = useState<MasterOption[]>([]);
  // Which quick-add dialog is open; a unit one remembers the row that asked for it.
  const [quickAddDialog, setQuickAddDialog] = useState<{ kind: "category" } | { kind: "unit"; row: number } | { kind: "rack" } | null>(
    null,
  );
  const formRef = useRef<HTMLFormElement>(null);
  const autoFilledOnce = useRef(false);
  const handledSubmit = useRef(0);

  const {
    control,
    register,
    handleSubmit,
    watch,
    setValue,
    getValues,
    setError,
    reset,
    formState: { errors, isSubmitting, isDirty, submitCount },
  } = useForm<ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues,
  });
  useUnsavedChangesWarning(isDirty && !isSubmitting && !readOnly);
  const draft = useFormDraft({ storageKey: draftKey, values: watch(), dirty: isDirty });
  const resumeDraft = () => {
    const found = draft.resume();
    if (found) {
      reset({ ...defaultValues, ...found.values }, { keepDefaultValues: true });
    }
  };
  const problems = problemsByTab(errors);
  const firstTabWithProblem = PRODUCT_TABS.find((item) => problems[item.id] > 0)?.id;

  // After a failed save, show the first tab that has an error and move the
  // focus to its first invalid field. Fields above the tabs are always on screen,
  // so they can take focus even when the tab has changed. Runs once per save
  // attempt, so choosing another tab afterwards is never undone.
  useEffect(() => {
    if (submitCount === handledSubmit.current) {
      return;
    }
    handledSubmit.current = submitCount;
    if (!firstTabWithProblem) {
      return;
    }
    if (problems[tab] === 0) {
      setTab(firstTabWithProblem);
    }
    requestAnimationFrame(() => {
      const form = formRef.current;
      if (!form) {
        return;
      }
      const invalid = Array.from(form.querySelectorAll<HTMLElement>("[aria-invalid='true']"));
      (invalid.find((field) => !field.closest("[hidden]")) ?? invalid[0])?.focus();
    });
  });
  const { fields, append, remove } = useFieldArray({ control, name: "units" });
  const code = watch("code");
  const productType = watch("productType");
  const drugClass = watch("drugClass");
  const requiresPrescription = watch("requiresPrescription");
  const units = watch("units");
  const referenceCostAmount = watch("referenceCostAmount");
  const hetApplies = productType === "drug" || productType === "medical_device";
  const categoryIds = watch("categoryIds");
  const allCategories = useMemo(() => mergeOptions(categoryOptions, addedCategories), [categoryOptions, addedCategories]);
  const allUnits = useMemo(() => mergeOptions(unitOptions, addedUnits), [unitOptions, addedUnits]);
  const allRacks = useMemo(() => mergeOptions(rackOptions, addedRacks), [rackOptions, addedRacks]);
  const nameOfUnit = (unitId: string) => allUnits.find((option) => option.id === unitId)?.name ?? "";
  const unitNames = units.map((unit) => nameOfUnit(unit.unitId));
  const smallestName =
    nameOfUnit(units.find((unit) => unit.conversionFactor === 1)?.unitId ?? "") || "satuan terkecil";
  // A row offers the active units that no other row uses, and its own unit even if it was deactivated since.
  const unitsForRow = (index: number) => {
    const taken = new Set(units.filter((_, row) => row !== index).map((unit) => unit.unitId));
    const own = units[index]?.unitId;
    return allUnits.filter((option) => !taken.has(option.id) && (option.isActive || option.id === own));
  };
  const pendingUnit = useRef<{ row: number; id: string } | null>(null);
  useEffect(() => {
    const pending = pendingUnit.current;
    if (pending && allUnits.some((option) => option.id === pending.id)) {
      pendingUnit.current = null;
      setValue(`units.${pending.row}.unitId`, pending.id, { shouldDirty: true, shouldValidate: true });
    }
  }, [allUnits, setValue]);
  const hasActiveCategory = allCategories.some((option) => option.isActive);
  const hasActiveUnit = allUnits.some((option) => option.isActive);
  const categoriesAtLimit = categoryIds.length >= MAX_CATEGORIES;

  // HET exists only for drugs and medical devices; switching to Barang umum
  // clears it so the hidden field cannot keep an invalid value.
  useEffect(() => {
    if (!hetApplies && getValues("hetAmount")) {
      setValue("hetAmount", "", { shouldValidate: true });
    }
  }, [hetApplies, getValues, setValue]);

  const generate = async () => {
    const base = generateSku(getValues("productType"), getValues("name"));
    if (!base || readOnly) {
      return;
    }
    setSearchingSku(true);
    try {
      const resolved = await resolveSkuCollision(base, searchProductCodes);
      setValue("code", resolved, { shouldValidate: true });
      setAutoGenerated(true);
      autoFilledOnce.current = true;
    } finally {
      setSearchingSku(false);
    }
  };

  const nameField = register("name");
  const codeField = register("code");

  const submit = handleSubmit(async (values) => {
    if (readOnly || !onSubmit) {
      return;
    }
    try {
      await onSubmit(values);
      draft.finish();
    } catch (error) {
      if (isApiError(error)) {
        // The API names the offending unit by its id in the master (details.unitId).
        const unitId = error.details.unitId;
        const index =
          typeof unitId === "string" ? getValues("units").findIndex((unit) => unit.unitId === unitId) : -1;
        if (error.code === "PRODUCT_CODE_TAKEN") {
          setError("code", { message: messageForCode(error.code) });
          return;
        }
        if (error.code === "BARCODE_TAKEN") {
          setError("barcode", { message: messageForCode(error.code) });
          return;
        }
        if (
          (error.code === "UNIT_NAME_DUPLICATE" || error.code === "UNIT_NOT_FOUND" || error.code === "UNIT_INACTIVE") &&
          index >= 0
        ) {
          setError(`units.${index}.unitId`, { message: messageForCode(error.code) });
          return;
        }
        if (
          error.code === "PRODUCT_CATEGORY_LIMIT_EXCEEDED" ||
          error.code === "PRODUCT_CATEGORY_NOT_FOUND" ||
          error.code === "PRODUCT_CATEGORY_INACTIVE"
        ) {
          // The categories are above the tabs, so the error is already on screen.
          setError("categoryIds", { message: messageForCode(error.code) });
          return;
        }
        if (error.code === "UNIT_FACTOR_INVALID" && index >= 0) {
          setError(`units.${index}.conversionFactor`, { message: messageForCode(error.code) });
          return;
        }
        if (error.code === "PRICE_EXCEEDS_HET" && index >= 0) {
          setError(`units.${index}.sellingPriceAmount`, { message: messageForCode(error.code) });
          return;
        }
        if (error.code === "SMALLEST_UNIT_REQUIRED" || error.code === "DUPLICATE_SMALLEST_UNIT") {
          setError("units.0.conversionFactor", { message: messageForCode(error.code) });
          return;
        }
        if (error.code === "SMALLEST_UNIT_LOCKED") {
          setSmallestUnitLocked(true);
          setError("root", { message: messageForCode(error.code) });
          return;
        }
        const field = error.details.field;
        if (typeof field === "string" && Object.hasOwn(FIELD_MESSAGES, field)) {
          setError(field as keyof ProductFormValues, { message: FIELD_MESSAGES[field] });
          return;
        }
      }
      setError("root", { message: messageForError(error) });
    }
  });

  const onCategorySaved = (saved: ProductCategory) => {
    setAddedCategories((current) => [...current, { id: saved.id, name: saved.name, isActive: saved.isActive }]);
    const chosen = getValues("categoryIds");
    if (chosen.length < MAX_CATEGORIES && !chosen.includes(saved.id)) {
      setValue("categoryIds", [...chosen, saved.id], { shouldDirty: true, shouldValidate: true });
    }
  };
  const onUnitSaved = (saved: Unit, row: number) => {
    // The unit select is an uncontrolled field: its new <option> is not in the page until the next render,
    // so the row is set to the new unit by the effect below, after that render, never here.
    pendingUnit.current = { row, id: saved.id };
    setAddedUnits((current) => [...current, { id: saved.id, name: saved.name, isActive: saved.isActive }]);
  };

  const onRackSaved = (saved: Rack) => {
    setAddedRacks((current) => [...current, { id: saved.id, name: saved.name, isActive: saved.isActive }]);
    setValue("rackId", saved.id, { shouldDirty: true, shouldValidate: true });
  };

  // The quick-add dialogs sit beside the form, not inside it: a dialog draws into the body, but React
  // still bubbles its inner form's submit event up to the product form, which would save the product.
  return (
    <>
    <form ref={formRef} onSubmit={submit} noValidate className={readOnly ? "view-mode" : undefined}>
      <FormToolbar
        editable={!readOnly}
        dirty={isDirty}
        pending={isSubmitting}
        submitLabel={mode === "create" ? "Simpan" : "Simpan perubahan"}
        cancelTo={cancelTo}
        onCancel={draft.finish}
      >
        <TabList
          label="Bagian produk"
          idPrefix="product-form"
          value={tab}
          onChange={(id) => setTab(id as ProductTabId)}
          tabs={PRODUCT_TABS.map((item) => ({ ...item, problems: problems[item.id] }))}
        />
      </FormToolbar>

      <div className="space-y-6">
        {errors.root?.message && <Alert>{errors.root.message}</Alert>}

        {/* Always on screen: the identity of the product and its selling status. */}
        <Card>
          <CardContent className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Controller
                  control={control}
                  name="productType"
                  render={({ field }) => (
                    <Segmented
                      label="Jenis"
                      disabled={readOnly}
                      invalid={Boolean(errors.productType)}
                      aria-describedby={errors.productType ? "product-type-error" : undefined}
                      value={field.value}
                      onChange={field.onChange}
                      options={[
                        ...PRODUCT_TYPE_OPTIONS,
                        // Jasa is decided but not built yet; it is shown so the row is complete.
                        SERVICE_OPTION,
                      ]}
                    />
                  )}
                />
                {errors.productType && (
                  <FieldError id="product-type-error">
                    {errors.productType.message}
                  </FieldError>
                )}
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="product-name" required>Nama produk</Label>
                <Input
                  id="product-name"
                  className="mt-1"
                  disabled={readOnly}
                  invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? "product-name-error" : undefined}
                  {...nameField}
                  onBlur={async (event) => {
                    nameField.onBlur(event);
                    if (
                      mode === "create" &&
                      !autoFilledOnce.current &&
                      !getValues("code") &&
                      !readOnly
                    ) {
                      await generate();
                    }
                  }}
                />
                {errors.name && (
                  <FieldError id="product-name-error">
                    {errors.name.message}
                  </FieldError>
                )}
              </div>
              <div>
                <Label htmlFor="product-code" required>SKU</Label>
                <div className="mt-1 flex gap-2">
                  <Input
                    id="product-code"
                    className="flex-1"
                    disabled={readOnly}
                    invalid={Boolean(errors.code)}
                    aria-describedby={errors.code ? "product-code-error" : undefined}
                    {...codeField}
                    onChange={(event) => {
                      void codeField.onChange(event);
                      setAutoGenerated(false);
                    }}
                  />
                  {mode === "create" && !readOnly && (
                    <Button
                      type="button"
                      variant="secondary"
                      loading={searchingSku}
                      disabled={Boolean(code && !autoGenerated)}
                      onClick={() => void generate()}
                    >
                      {!searchingSku && <RefreshCw className="size-4" aria-hidden="true" />}
                      {searchingSku ? "Mencari…" : "Buatkan SKU"}
                    </Button>
                  )}
                </div>
                {errors.code ? (
                  <FieldError id="product-code-error">
                    {errors.code.message}
                  </FieldError>
                ) : (
                  mode === "create" && (
                    <FieldHint>
                      Dibuat otomatis dari nama. Kode yang Anda ketik tidak ditimpa.
                    </FieldHint>
                  )
                )}
              </div>
              <div>
                <Label htmlFor="product-drug-class" required={productType === "drug"}>
                  Golongan obat
                </Label>
                <Select
                  id="product-drug-class"
                  className="mt-1"
                  disabled={readOnly}
                  aria-invalid={Boolean(errors.drugClass) || undefined}
                  aria-describedby={errors.drugClass ? "product-drug-class-error" : undefined}
                  // Choosing a controlled class turns the prescription switch on; it can be turned off again.
                  // Only a choice by the user does this, so a saved "off" stays off when the form opens.
                  {...register("drugClass", {
                    onChange: (event) => {
                      if (CONTROLLED_DRUG_CLASSES.includes(event.target.value as DrugClass)) {
                        setValue("requiresPrescription", true, { shouldDirty: true });
                      }
                    },
                  })}
                >
                  <option value="">Tidak ditentukan</option>
                  {DRUG_CLASS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
                {errors.drugClass ? (
                  <FieldError id="product-drug-class-error">
                    {errors.drugClass.message}
                  </FieldError>
                ) : (
                  <FieldHint>Memilih golongan selain bebas dan bebas terbatas menyalakan "Memerlukan resep".</FieldHint>
                )}
              </div>
              <div>
                <Label htmlFor="product-category">Kategori</Label>
                <Controller
                  control={control}
                  name="categoryIds"
                  render={({ field }) => (
                    <MultiSelect
                      id="product-category"
                      className="mt-1"
                      itemNoun="kategori"
                      options={allCategories}
                      value={field.value}
                      onChange={(next) => {
                        field.onChange(next);
                      }}
                      max={MAX_CATEGORIES}
                      readOnly={readOnly}
                      invalid={Boolean(errors.categoryIds)}
                      describedBy={errors.categoryIds ? "product-category-error" : "product-category-hint"}
                      action={
                        quickAdd?.category ? (
                          <QuickAddButton
                            noun="kategori"
                            disabled={categoriesAtLimit}
                            onClick={() => setQuickAddDialog({ kind: "category" })}
                          />
                        ) : undefined
                      }
                    />
                  )}
                />
                {errors.categoryIds ? (
                  <FieldError id="product-category-error">{errors.categoryIds.message}</FieldError>
                ) : readOnly ? null : !hasActiveCategory && quickAdd?.category ? (
                  <FieldHint id="product-category-hint">
                    Belum ada kategori aktif.{" "}
                    <TextLink to={PATHS.masterdata.productCategories.list} target="_blank" rel="noopener noreferrer">
                      Buat kategori pertama
                    </TextLink>
                    .
                  </FieldHint>
                ) : (
                  <FieldHint id="product-category-hint">{`Pilih paling banyak ${MAX_CATEGORIES} kategori.`}</FieldHint>
                )}
              </div>
              <div>
                <Label htmlFor="product-tax">Pajak</Label>
                <Select id="product-tax" className="mt-1" disabled={readOnly} {...register("taxRuleId")}>
                  <option value="">Tidak kena pajak</option>
                  {taxRules.map((rule) => (
                    <option key={rule.id} value={rule.id}>
                      {rule.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <Switch
              label="Dijual"
              description="Matikan untuk menyembunyikan produk dari POS. Produk tidak pernah dihapus."
              disabled={readOnly}
              {...register("isSold")}
            />
          </CardContent>
        </Card>

        <TabPanel idPrefix="product-form" id="units" value={tab} className="space-y-6">
          <Card>
            <CardContent className="space-y-4">
              <Switch
                label="Lihat margin"
                description="Tampilkan harga pokok, laba, dan persentase tiap satuan."
                disabled={readOnly}
                checked={showMargin}
                onChange={(event) => setShowMargin(event.target.checked)}
              />
              <UnitMarginTable
                fields={fields}
                units={units}
                unitNames={unitNames}
                unitsForRow={unitsForRow}
                smallestName={smallestName}
                referenceCost={referenceCostAmount}
                readOnly={readOnly}
                smallestUnitLocked={smallestUnitLocked}
                control={control}
                register={register}
                unitErrors={units.map((_, index) => errors.units?.[index]?.unitId?.message)}
                factorErrors={units.map((_, index) => errors.units?.[index]?.conversionFactor?.message)}
                priceErrors={units.map((_, index) => errors.units?.[index]?.sellingPriceAmount?.message)}
                listError={errors.units?.message}
                showMargin={showMargin}
                quickAddUnit={quickAdd?.unit ? (row) => setQuickAddDialog({ kind: "unit", row }) : undefined}
                onRemove={remove}
                onAdd={() => {
                  const factors = getValues("units").map((unit) => unit.conversionFactor);
                  append({
                    unitId: "",
                    conversionFactor: (Math.max(...factors, 1) + 1) || 2,
                    sellingPriceAmount: "0.00",
                  });
                }}
                onPriceChange={(index, value) =>
                  setValue(`units.${index}.sellingPriceAmount`, value, {
                    shouldDirty: true,
                    shouldValidate: true,
                  })
                }
                emptyMasterHint={
                  !readOnly && !hasActiveUnit && quickAdd?.unit ? (
                    <FieldHint>
                      Belum ada satuan aktif.{" "}
                      <TextLink to={PATHS.masterdata.units.list} target="_blank" rel="noopener noreferrer">
                        Buat satuan pertama
                      </TextLink>
                      .
                    </FieldHint>
                  ) : undefined
                }
              />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="product-reference-cost">Harga pokok acuan (per {smallestName})</Label>
                <Controller
                  control={control}
                  name="referenceCostAmount"
                  render={({ field }) => (
                    <MoneyInput
                      id="product-reference-cost"
                      className="mt-1"
                      disabled={readOnly}
                      invalid={Boolean(errors.referenceCostAmount)}
                      aria-describedby={
                        errors.referenceCostAmount ? "product-reference-cost-error" : undefined
                      }
                      value={field.value}
                      onValueChange={field.onChange}
                      onBlur={field.onBlur}
                    />
                  )}
                />
                {errors.referenceCostAmount && (
                  <FieldError id="product-reference-cost-error">
                    {errors.referenceCostAmount.message}
                  </FieldError>
                )}
                <FieldHint>
                  Dasar menetapkan harga jual. HPP (harga pokok penjualan) mengikuti biaya batch, bukan angka ini.
                </FieldHint>
              </div>
              {hetApplies ? (
                <div>
                  <Label htmlFor="product-het">HET (per {smallestName})</Label>
                  <Controller
                    control={control}
                    name="hetAmount"
                    render={({ field }) => (
                      <MoneyInput
                        id="product-het"
                        className="mt-1"
                        allowEmpty
                        disabled={readOnly}
                        invalid={Boolean(errors.hetAmount)}
                        aria-describedby={errors.hetAmount ? "product-het-error" : undefined}
                        value={field.value}
                        onValueChange={field.onChange}
                        onBlur={field.onBlur}
                      />
                    )}
                  />
                  {errors.hetAmount && (
                    <FieldError id="product-het-error">
                      {errors.hetAmount.message}
                    </FieldError>
                  )}
                  <FieldHint>
                    HET (harga eceran tertinggi). Harga tiap satuan tidak boleh melebihi HET dikali faktornya.
                  </FieldHint>
                </div>
              ) : (
                <FieldHint className="self-end">HET hanya berlaku untuk Obat dan Alat kesehatan.</FieldHint>
              )}
            </CardContent>
          </Card>
        </TabPanel>

        <TabPanel idPrefix="product-form" id="purchase" value={tab} className="space-y-6">
          <Card>
            <CardContent className="space-y-4">
              <Switch
                label="Lacak per batch"
                description="Nomor batch dan kedaluwarsa wajib diisi saat penerimaan."
                disabled={readOnly}
                {...register("tracksBatch")}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Aturan pembelian</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <Label htmlFor="product-min-stock">Stok minimum ({smallestName})</Label>
                  <Controller
                    control={control}
                    name="minStock"
                    render={({ field }) => (
                      <QuantityInput
                        id="product-min-stock"
                        className="mt-1"
                        allowEmpty
                        disabled={readOnly}
                        invalid={Boolean(errors.minStock)}
                        aria-describedby={errors.minStock ? "product-min-stock-error" : undefined}
                        value={field.value}
                        onValueChange={field.onChange}
                        onBlur={field.onBlur}
                      />
                    )}
                  />
                  {errors.minStock && (
                    <FieldError id="product-min-stock-error">
                      {errors.minStock.message}
                    </FieldError>
                  )}
                  <FieldHint>Kosong berarti produk tidak masuk Defecta (daftar barang yang perlu dipesan).</FieldHint>
                </div>
                <div>
                  <Label htmlFor="product-max-stock">Stok maksimal ({smallestName})</Label>
                  <Controller
                    control={control}
                    name="maxStock"
                    render={({ field }) => (
                      <QuantityInput
                        id="product-max-stock"
                        className="mt-1"
                        allowEmpty
                        disabled={readOnly}
                        invalid={Boolean(errors.maxStock)}
                        aria-describedby={errors.maxStock ? "product-max-stock-error" : undefined}
                        value={field.value}
                        onValueChange={field.onChange}
                        onBlur={field.onBlur}
                      />
                    )}
                  />
                  {errors.maxStock && (
                    <FieldError id="product-max-stock-error">
                      {errors.maxStock.message}
                    </FieldError>
                  )}
                </div>
                <div>
                  <Label htmlFor="product-buy-period">Periode beli (hari)</Label>
                  <Input
                    id="product-buy-period"
                    type="number"
                    min={0}
                    step={1}
                    className="mt-1"
                    disabled={readOnly}
                    invalid={Boolean(errors.buyPeriodDays)}
                    aria-describedby={errors.buyPeriodDays ? "product-buy-period-error" : undefined}
                    {...register("buyPeriodDays", { valueAsNumber: true })}
                  />
                  {errors.buyPeriodDays && (
                    <FieldError id="product-buy-period-error">
                      {errors.buyPeriodDays.message}
                    </FieldError>
                  )}
                  <FieldHint>
                    0 berarti 30 hari.
                  </FieldHint>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabPanel>

        <TabPanel idPrefix="product-form" id="details" value={tab} className="space-y-6">
          <Card>
            <CardContent className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <div>
                <Label htmlFor="product-manufacturer">Pabrik</Label>
                <Input
                  id="product-manufacturer"
                  className="mt-1"
                  disabled={readOnly}
                  {...register("manufacturer")}
                />
              </div>
              <div>
                <Label htmlFor="product-barcode">Barcode</Label>
                <Input
                  id="product-barcode"
                  className="mt-1"
                  disabled={readOnly}
                  invalid={Boolean(errors.barcode)}
                  aria-describedby={errors.barcode ? "product-barcode-error" : undefined}
                  {...register("barcode")}
                />
                {errors.barcode && (
                  <FieldError id="product-barcode-error">
                    {errors.barcode.message}
                  </FieldError>
                )}
              </div>
              <div>
                <Label htmlFor="product-active-ingredient">Zat aktif</Label>
                <Input
                  id="product-active-ingredient"
                  className="mt-1"
                  disabled={readOnly}
                  {...register("activeIngredient")}
                />
              </div>
              <div>
                <Label htmlFor="product-dosage-form">Bentuk dan kekuatan</Label>
                <Input
                  id="product-dosage-form"
                  className="mt-1"
                  disabled={readOnly}
                  placeholder="Misalnya Tablet 500 mg"
                  {...register("dosageForm")}
                />
              </div>
              <div>
                <Label htmlFor="product-registration">NIE (nomor izin edar)</Label>
                <Input
                  id="product-registration"
                  className="mt-1"
                  disabled={readOnly}
                  {...register("registrationNumber")}
                />
              </div>
              <div className="flex gap-2">
                <div className="flex-1">
                  <Label htmlFor="product-rack">Rak</Label>
                  <Select
                    id="product-rack"
                    className="mt-1"
                    disabled={readOnly}
                    aria-invalid={Boolean(errors.rackId) || undefined}
                    aria-describedby={
                      errors.rackId ? "product-rack-error" : undefined
                    }
                    {...register("rackId")}
                  >
                    <option value="">Tidak ada rak</option>
                    {allRacks.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.isActive ? option.name : `${option.name} (nonaktif)`}
                      </option>
                    ))}
                  </Select>
                  {errors.rackId ? (
                    <FieldError id="product-rack-error">{errors.rackId.message}</FieldError>
                  ) : (
                    <FieldHint>Penanda lokasi, bukan lokasi stok.</FieldHint>
                  )}
                </div>
                {quickAdd?.rack ? (
                  <QuickAddButton
                    noun="rak"
                    disabled={readOnly}
                    onClick={() => setQuickAddDialog({ kind: "rack" })}
                  />
                ) : undefined}
              </div>
              <div className="sm:col-span-2 xl:col-span-3">
                <Label htmlFor="product-indication">Indikasi</Label>
                <Textarea id="product-indication"
                  className="mt-1"
                  disabled={readOnly}
                  {...register("indication")}
                />
              </div>
              <div className="sm:col-span-2 xl:col-span-3">
                <Label htmlFor="product-notes">Catatan lainnya</Label>
                <Textarea id="product-notes"
                  className="mt-1"
                  disabled={readOnly}
                  {...register("notes")}
                />
              </div>
              <div className="sm:col-span-2 xl:col-span-3">
                <Switch
                  label="Memerlukan resep"
                  description="Nyalakan jika penjualan memerlukan resep."
                  disabled={readOnly}
                  {...register("requiresPrescription")}
                />
                {needsPrescriptionWarning(drugClass, requiresPrescription) && (
                  <PrescriptionWarning className="mt-2" />
                )}
                {errors.requiresPrescription && (
                  <FieldError>
                    {errors.requiresPrescription.message}
                  </FieldError>
                )}
              </div>
            </CardContent>
          </Card>
        </TabPanel>
      </div>
    </form>
    <FormDraftDialog savedAt={draft.found?.savedAt} onResume={resumeDraft} onDiscard={draft.discard} />

    {quickAdd?.category && (
      <MasterDialog<ProductCategory>
        open={quickAddDialog?.kind === "category"}
        onClose={() => setQuickAddDialog(null)}
        noun="kategori produk"
        hintNoun="kategori"
        nameTakenCode="PRODUCT_CATEGORY_NAME_TAKEN"
        historyEntity="product_category"
        save={(values) => quickAdd.category!(values)}
        onSaved={onCategorySaved}
      />
    )}
    {quickAdd?.unit && (
      <MasterDialog<Unit>
        open={quickAddDialog?.kind === "unit"}
        onClose={() => setQuickAddDialog(null)}
        noun="satuan"
        hintNoun="satuan"
        nameTakenCode="UNIT_NAME_TAKEN"
        historyEntity="unit"
        save={(values) => quickAdd.unit!(values)}
        onSaved={(saved) => quickAddDialog?.kind === "unit" && onUnitSaved(saved, quickAddDialog.row)}
      />
    )}
    {quickAdd?.rack && (
      <MasterDialog<Rack>
        open={quickAddDialog?.kind === "rack"}
        onClose={() => setQuickAddDialog(null)}
        noun="rak"
        hintNoun="rak"
        nameTakenCode="RACK_NAME_TAKEN"
        historyEntity="rack"
        save={(values) => quickAdd.rack!(values)}
        onSaved={onRackSaved}
      />
    )}
    </>
  );
}
