import type { components } from "@apotekerza/api-client";

/**
 * The API types the UI names directly. They come from the generated contract
 * (`packages/api-client`, built from `api/openapi.yaml`), so a schema change is
 * a type error here instead of a silent mismatch.
 */
export type Me = components["schemas"]["Me"];
export type User = components["schemas"]["User"];
export type AccessGroup = components["schemas"]["AccessGroup"];
export type LoginRequest = components["schemas"]["LoginRequest"];

// masterdata (docs/modules/masterdata.md)
export type Product = components["schemas"]["Product"];
export type ProductUnit = components["schemas"]["ProductUnit"];
export type ProductUnitInput = components["schemas"]["ProductUnitInput"];
export type ProductType = components["schemas"]["ProductType"];
export type DrugClass = components["schemas"]["DrugClass"];
export type CreateProductRequest = components["schemas"]["CreateProductRequest"];
export type UpdateProductRequest = components["schemas"]["UpdateProductRequest"];
export type ProductCategory = components["schemas"]["ProductCategory"];
export type ProductCategoryRef = components["schemas"]["ProductCategoryRef"];
export type CreateProductCategoryRequest = components["schemas"]["CreateProductCategoryRequest"];
export type UpdateProductCategoryRequest = components["schemas"]["UpdateProductCategoryRequest"];
export type Unit = components["schemas"]["Unit"];
export type CreateUnitRequest = components["schemas"]["CreateUnitRequest"];
export type UpdateUnitRequest = components["schemas"]["UpdateUnitRequest"];
export type Contact = components["schemas"]["Contact"];
export type CreateContactRequest = components["schemas"]["CreateContactRequest"];
export type UpdateContactRequest = components["schemas"]["UpdateContactRequest"];
export type TaxRule = components["schemas"]["TaxRule"];
export type CreateTaxRuleRequest = components["schemas"]["CreateTaxRuleRequest"];
export type UpdateTaxRuleRequest = components["schemas"]["UpdateTaxRuleRequest"];
export type Company = components["schemas"]["Company"];
export type UpdateCompanyRequest = components["schemas"]["UpdateCompanyRequest"];
export type Warehouse = components["schemas"]["Warehouse"];
export type CreateWarehouseRequest = components["schemas"]["CreateWarehouseRequest"];
export type UpdateWarehouseRequest = components["schemas"]["UpdateWarehouseRequest"];
export type Rack = components["schemas"]["Rack"];
export type CreateRackRequest = components["schemas"]["CreateRackRequest"];
export type UpdateRackRequest = components["schemas"]["UpdateRackRequest"];
export type GeneralSettings = components["schemas"]["GeneralSettings"];
export type UpdateGeneralSettingsRequest = components["schemas"]["UpdateGeneralSettingsRequest"];

// purchase (docs/modules/purchase.md)
export type GoodsReceipt = components["schemas"]["GoodsReceipt"];
export type GoodsReceiptSummary = components["schemas"]["GoodsReceiptSummary"];
export type ReceiveGoodsRequest = components["schemas"]["ReceiveGoodsRequest"];
export type Sale = components["schemas"]["Sale"];
export type SaleSummary = components["schemas"]["SaleSummary"];
export type SalePreview = components["schemas"]["SalePreview"];
export type PreviewSaleRequest = components["schemas"]["PreviewSaleRequest"];
export type CreateSaleRequest = components["schemas"]["CreateSaleRequest"];
export type PreviewGoodsReceiptRequest = components["schemas"]["PreviewGoodsReceiptRequest"];
export type GoodsReceiptPreview = components["schemas"]["GoodsReceiptPreview"];
