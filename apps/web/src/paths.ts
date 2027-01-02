/**
 * Every route path in one nested object (docs/conventions/naming.md §4).
 *
 * Components never write a path as a string literal: they call
 * `PATHS.identity.users.detail(userId)`. A module adds its own branch here and
 * its route tree in `features/<module>/routes.tsx`.
 *
 * The paths follow the naming convention: plural kebab-case resource, `new`
 * (never `create`), and `:<entity>Id` (never `:id`).
 */
export const PATHS = {
  home: "/",
  login: "/login",
  identity: {
    users: {
      list: "/identity/users",
      create: "/identity/users/new",
      detail: (userId: string) => `/identity/users/${userId}`,
      edit: (userId: string) => `/identity/users/${userId}/edit`,
    },
    accessGroups: {
      list: "/identity/access-groups",
      create: "/identity/access-groups/new",
      detail: (accessGroupId: string) => `/identity/access-groups/${accessGroupId}`,
      edit: (accessGroupId: string) => `/identity/access-groups/${accessGroupId}/edit`,
    },
  },
  pos: {
    cashier: "/pos",
    sales: {
      list: "/pos/sales",
      detail: (saleId: string) => `/pos/sales/${saleId}`,
    },
  },
  purchase: {
    goodsReceipts: {
      list: "/purchase/goods-receipts",
      create: "/purchase/goods-receipts/new",
      detail: (goodsReceiptId: string) => `/purchase/goods-receipts/${goodsReceiptId}`,
    },
  },
  masterdata: {
    products: {
      list: "/masterdata/products",
      create: "/masterdata/products/new",
      detail: (productId: string) => `/masterdata/products/${productId}`,
      edit: (productId: string) => `/masterdata/products/${productId}/edit`,
    },
    // A small master has the list route only: create and edit are a dialog
    // (docs/design-system.md, "Small masters").
    productCategories: {
      list: "/masterdata/product-categories",
    },
    units: {
      list: "/masterdata/units",
    },
    // A small master has the list route only: create and edit are a dialog
    // (docs/design-system.md, "Small masters"). Gudang has one extra field
    // (kepala gudang); Rak has none.
    warehouses: {
      list: "/masterdata/warehouses",
    },
    racks: {
      list: "/masterdata/racks",
    },
    contacts: {
      list: "/masterdata/contacts",
      create: "/masterdata/contacts/new",
      detail: (contactId: string) => `/masterdata/contacts/${contactId}`,
      edit: (contactId: string) => `/masterdata/contacts/${contactId}/edit`,
    },
    taxRules: {
      list: "/masterdata/tax-rules",
      create: "/masterdata/tax-rules/new",
      detail: (taxRuleId: string) => `/masterdata/tax-rules/${taxRuleId}`,
      edit: (taxRuleId: string) => `/masterdata/tax-rules/${taxRuleId}/edit`,
    },
    generalSettings: { list: "/masterdata/general-settings" },
    companies: {
      // No company list or create endpoint: the menu entry redirects to the
      // detail of companyId from the signed-in user's session (ADR-0010).
      list: "/masterdata/companies",
      detail: (companyId: string) => `/masterdata/companies/${companyId}`,
      edit: (companyId: string) => `/masterdata/companies/${companyId}/edit`,
    },
  },
} as const;
