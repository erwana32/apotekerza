import { Database, Layers, Warehouse, Settings } from "lucide-react";

import { CompanyDetailPage } from "@/features/masterdata/companies/pages/CompanyDetailPage";
import { WarehouseListPage } from "@/features/masterdata/warehouses/pages/WarehouseListPage";
import { RackListPage } from "@/features/masterdata/racks/pages/RackListPage";
import { ProductCategoryListPage } from "@/features/masterdata/productCategories/pages/ProductCategoryListPage";
import { UnitListPage } from "@/features/masterdata/units/pages/UnitListPage";
import { ProductCreatePage } from "@/features/masterdata/products/pages/ProductCreatePage";
import { ProductDetailPage } from "@/features/masterdata/products/pages/ProductDetailPage";
import { ProductEditPage } from "@/features/masterdata/products/pages/ProductEditPage";
import { ProductListPage } from "@/features/masterdata/products/pages/ProductListPage";
import { GeneralSettingsPage } from "./generalSettings/pages/GeneralSettingsPage";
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
    permission: "ms.product.read",
    element: <ProductListPage />,
    menu: { group: "Master Data", label: "Produk", groupIcon: Database },
  },
  {
    path: PATHS.masterdata.products.create,
    title: "Produk baru",
    permission: "ms.product.write",
    element: <ProductCreatePage />,
  },
  {
    path: PATHS.masterdata.products.detail(":productId"),
    title: "Detail produk",
    permission: "ms.product.read",
    element: <ProductDetailPage />,
  },
  {
    path: PATHS.masterdata.products.edit(":productId"),
    title: "Ubah produk",
    permission: "ms.product.write",
    element: <ProductEditPage />,
  },
  {
    path: PATHS.masterdata.productCategories.list,
    title: "Kategori produk",
    permission: "ms.category.read",
    element: <ProductCategoryListPage />,
    menu: { group: "Master Data", label: "Kategori produk", groupIcon: Database },
  },
  {
    path: PATHS.masterdata.units.list,
    title: "Satuan",
    permission: "ms.unit.read",
    element: <UnitListPage />,
    menu: { group: "Master Data", label: "Satuan", groupIcon: Database },
  },
  {
    path: PATHS.masterdata.warehouses.list,
    title: "Gudang",
    permission: "ms.warehouse.read",
    element: <WarehouseListPage />,
    menu: { group: "Master Data", label: "Gudang", groupIcon: Warehouse },
  },
  {
    path: PATHS.masterdata.racks.list,
    title: "Rak",
    permission: "ms.rack.read",
    element: <RackListPage />,
    menu: { group: "Master Data", label: "Rak", groupIcon: Layers },
  },
  {
    path: PATHS.masterdata.contacts.list,
    title: "Kontak",
    permission: "ms.contact.read",
    element: <ContactListPage />,
    menu: { group: "Master Data", label: "Kontak", groupIcon: Database },
  },
  {
    path: PATHS.masterdata.contacts.create,
    title: "Kontak baru",
    permission: "ms.contact.write",
    element: <ContactCreatePage />,
  },
  {
    path: PATHS.masterdata.contacts.detail(":contactId"),
    title: "Detail kontak",
    permission: "ms.contact.read",
    element: <ContactDetailPage />,
  },
  {
    path: PATHS.masterdata.contacts.edit(":contactId"),
    title: "Ubah kontak",
    permission: "ms.contact.write",
    element: <ContactEditPage />,
  },
  {
    path: PATHS.masterdata.taxRules.list,
    title: "Aturan pajak",
    permission: "ms.tax.read",
    element: <TaxRuleListPage />,
    menu: { group: "Master Data", label: "Aturan pajak", groupIcon: Database },
  },
  {
    path: PATHS.masterdata.taxRules.create,
    title: "Aturan pajak baru",
    permission: "ms.tax.write",
    element: <TaxRuleCreatePage />,
  },
  {
    path: PATHS.masterdata.taxRules.detail(":taxRuleId"),
    title: "Detail aturan pajak",
    permission: "ms.tax.read",
    element: <TaxRuleDetailPage />,
  },
  {
    path: PATHS.masterdata.taxRules.edit(":taxRuleId"),
    title: "Ubah aturan pajak",
    permission: "ms.tax.write",
    element: <TaxRuleEditPage />,
  },
  {
    path: PATHS.masterdata.companies.list,
    title: "Perusahaan",
    permission: "ms.company.read",
    element: <CompanyRedirectPage />,
    menu: { group: "Pengaturan", label: "Perusahaan", groupIcon: Settings },
  },
  {
    path: PATHS.masterdata.companies.detail(":companyId"),
    title: "Detail perusahaan",
    permission: "ms.company.read",
    element: <CompanyDetailPage />,
  },
  {
    path: PATHS.masterdata.companies.edit(":companyId"),
    title: "Ubah perusahaan",
    permission: "ms.company.write",
    element: <CompanyEditPage />,
  },
  {
    path: PATHS.masterdata.generalSettings.list,
    title: "Umum",
    permission: "ms.setting.read",
    element: <GeneralSettingsPage />,
    menu: { group: "Pengaturan", label: "Umum", groupIcon: Settings },
  },
];
