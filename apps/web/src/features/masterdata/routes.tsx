import { Building, Contact, Package, ReceiptText } from "lucide-react";

import { CompanyDetailPage } from "@/features/masterdata/companies/pages/CompanyDetailPage";
import { ProductCreatePage } from "@/features/masterdata/products/pages/ProductCreatePage";
import { ProductDetailPage } from "@/features/masterdata/products/pages/ProductDetailPage";
import { ProductEditPage } from "@/features/masterdata/products/pages/ProductEditPage";
import { ProductListPage } from "@/features/masterdata/products/pages/ProductListPage";
import { CompanyEditPage } from "@/features/masterdata/companies/pages/CompanyEditPage";
import { CompanyRedirectPage } from "@/features/masterdata/companies/pages/CompanyRedirectPage";
import { ContactCreatePage } from "@/features/masterdata/contacts/pages/ContactCreatePage";
import { ContactDetailPage } from "@/features/masterdata/contacts/pages/ContactDetailPage";
import { ContactEditPage } from "@/features/masterdata/contacts/pages/ContactEditPage";
import { ContactListPage } from "@/features/masterdata/contacts/pages/ContactListPage";
import { TaxRuleCreatePage } from "@/features/masterdata/taxRules/pages/TaxRuleCreatePage";
import { TaxRuleDetailPage } from "@/features/masterdata/taxRules/pages/TaxRuleDetailPage";
import { TaxRuleEditPage } from "@/features/masterdata/taxRules/pages/TaxRuleEditPage";
import { TaxRuleListPage } from "@/features/masterdata/taxRules/pages/TaxRuleListPage";
import { PATHS } from "@/paths";
import type { AppRoute } from "@/shared/routes";

/**
 * The masterdata route tree, one entry per screen (apps/web/AGENTS.md).
 *
 * The paths, permissions, and menu entries are declared here, and every route
 * now has its real screen. The guard and the sidebar are wired for all of them.
 * The four list routes carry `menu`, so
 * "Master Data" is derived from this tree and filtered by permission like every
 * other group.
 */
export const masterdataRoutes: AppRoute[] = [
  {
    path: PATHS.masterdata.products.list,
    title: "Produk",
    permission: "masterdata.product.read",
    element: <ProductListPage />,
    menu: { group: "Master Data", label: "Produk", icon: Package },
  },
  {
    path: PATHS.masterdata.products.create,
    title: "Produk baru",
    permission: "masterdata.product.write",
    element: <ProductCreatePage />,
  },
  {
    path: PATHS.masterdata.products.detail(":productId"),
    title: "Detail produk",
    permission: "masterdata.product.read",
    element: <ProductDetailPage />,
  },
  {
    path: PATHS.masterdata.products.edit(":productId"),
    title: "Ubah produk",
    permission: "masterdata.product.write",
    element: <ProductEditPage />,
  },
  {
    path: PATHS.masterdata.contacts.list,
    title: "Kontak",
    permission: "masterdata.contact.read",
    element: <ContactListPage />,
    menu: { group: "Master Data", label: "Kontak", icon: Contact },
  },
  {
    path: PATHS.masterdata.contacts.create,
    title: "Kontak baru",
    permission: "masterdata.contact.write",
    element: <ContactCreatePage />,
  },
  {
    path: PATHS.masterdata.contacts.detail(":contactId"),
    title: "Detail kontak",
    permission: "masterdata.contact.read",
    element: <ContactDetailPage />,
  },
  {
    path: PATHS.masterdata.contacts.edit(":contactId"),
    title: "Ubah kontak",
    permission: "masterdata.contact.write",
    element: <ContactEditPage />,
  },
  {
    path: PATHS.masterdata.taxRules.list,
    title: "Aturan pajak",
    permission: "masterdata.tax.read",
    element: <TaxRuleListPage />,
    menu: { group: "Master Data", label: "Aturan pajak", icon: ReceiptText },
  },
  {
    path: PATHS.masterdata.taxRules.create,
    title: "Aturan pajak baru",
    permission: "masterdata.tax.write",
    element: <TaxRuleCreatePage />,
  },
  {
    path: PATHS.masterdata.taxRules.detail(":taxRuleId"),
    title: "Detail aturan pajak",
    permission: "masterdata.tax.read",
    element: <TaxRuleDetailPage />,
  },
  {
    path: PATHS.masterdata.taxRules.edit(":taxRuleId"),
    title: "Ubah aturan pajak",
    permission: "masterdata.tax.write",
    element: <TaxRuleEditPage />,
  },
  {
    path: PATHS.masterdata.companies.list,
    title: "Perusahaan / Apotek",
    permission: "masterdata.company.read",
    element: <CompanyRedirectPage />,
    menu: { group: "Master Data", label: "Perusahaan / Apotek", icon: Building },
  },
  {
    path: PATHS.masterdata.companies.detail(":companyId"),
    title: "Detail perusahaan",
    permission: "masterdata.company.read",
    element: <CompanyDetailPage />,
  },
  {
    path: PATHS.masterdata.companies.edit(":companyId"),
    title: "Ubah perusahaan",
    permission: "masterdata.company.write",
    element: <CompanyEditPage />,
  },
];
