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
