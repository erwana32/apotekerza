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
export type Contact = components["schemas"]["Contact"];
export type CreateContactRequest = components["schemas"]["CreateContactRequest"];
export type UpdateContactRequest = components["schemas"]["UpdateContactRequest"];
export type TaxRule = components["schemas"]["TaxRule"];
export type CreateTaxRuleRequest = components["schemas"]["CreateTaxRuleRequest"];
export type UpdateTaxRuleRequest = components["schemas"]["UpdateTaxRuleRequest"];
export type Company = components["schemas"]["Company"];
export type UpdateCompanyRequest = components["schemas"]["UpdateCompanyRequest"];
