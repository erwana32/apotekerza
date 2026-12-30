import type { DrugClass } from "@/shared/api/types";

/**
 * Controlled classes: choosing one turns "Memerlukan resep" on, and they carry
 * the warning whatever the switch says (Needs APJ confirmation).
 */
export const CONTROLLED_DRUG_CLASSES: readonly DrugClass[] = [
  "prescription",
  "oot",
  "psychotropic",
  "narcotic",
  "precursor",
];

export const PRESCRIPTION_WARNING = "Obat ini memerlukan resep";

/** The warning shows for a controlled class or when the switch is on. */
export function needsPrescriptionWarning(drugClass: string | null | undefined, requiresPrescription: boolean): boolean {
  return requiresPrescription || CONTROLLED_DRUG_CLASSES.includes(drugClass as DrugClass);
}
