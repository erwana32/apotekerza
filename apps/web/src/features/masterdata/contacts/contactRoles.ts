import type { Contact } from "@/shared/api/types";

/** contactRoles renders the three role flags as one Indonesian cell. */
export function contactRoles(contact: Contact): string {
  const roles: string[] = [];
  if (contact.isSupplier) {
    roles.push("Pemasok");
  }
  if (contact.isCustomer) {
    roles.push("Pelanggan");
  }
  if (contact.isPbf) {
    roles.push("PBF");
  }
  return roles.join(", ");
}
