// Package domain holds the masterdata entities and the rules that need no
// database and no HTTP.
package domain

import (
	"fmt"
	"net/http"
)

// Error is a domain error carrying the stable API code, its HTTP status, and
// optional machine-readable detail. Errors are values: callers compare with
// errors.Is/errors.As, never on message text.
type Error struct {
	// code is the stable UPPER_SNAKE code the frontend maps to Indonesian text.
	// It is unexported so Code() can satisfy platform/apierror.APIError without
	// a field/method name clash.
	code string
	// Status is the HTTP status the handler returns.
	Status int
	// Developer is the English message for developers; never user-facing text.
	Developer string
	// detail is optional machine-readable detail, e.g. the offending field.
	detail map[string]any
	// Err is the wrapped cause, kept for logs and errors.Is.
	Err error
}

func (e *Error) Error() string {
	if e.Err != nil {
		return fmt.Sprintf("%s: %s: %v", e.code, e.Developer, e.Err)
	}
	return fmt.Sprintf("%s: %s", e.code, e.Developer)
}

// Unwrap exposes the cause so errors.Is/errors.As keep working.
func (e *Error) Unwrap() error { return e.Err }

// Code satisfies platform/apierror.APIError.
func (e *Error) Code() string { return e.code }

// StatusCode satisfies platform/apierror.APIError.
func (e *Error) StatusCode() int { return e.Status }

// DeveloperMessage satisfies platform/apierror.APIError.
func (e *Error) DeveloperMessage() string { return e.Developer }

// Detail returns the machine-readable detail, or nil.
func (e *Error) Detail() map[string]any { return e.detail }

// WithDetail returns a copy carrying detail, so the shared sentinel values are
// never mutated.
func (e *Error) WithDetail(key string, value any) *Error {
	detail := make(map[string]any, len(e.detail)+1)
	for k, v := range e.detail {
		detail[k] = v
	}
	detail[key] = value
	copyOfValue := *e
	copyOfValue.detail = detail
	return &copyOfValue
}

// newError builds an Error from a code, status, message and cause.
func newError(code string, status int, developer string, cause error) *Error {
	return &Error{code: code, Status: status, Developer: developer, Err: cause}
}

// ErrValidation returns a validation failure for one field.
func ErrValidation(field, reason string) *Error {
	e := newError("VALIDATION_FAILED", http.StatusUnprocessableEntity, "validation failed", nil)
	e.detail = map[string]any{"field": field, "reason": reason}
	return e
}

// ErrProductNotFound is returned when the product does not exist.
var ErrProductNotFound = newError("PRODUCT_NOT_FOUND", http.StatusNotFound, "product not found", nil)

// ErrContactNotFound is returned when the contact does not exist.
var ErrContactNotFound = newError("CONTACT_NOT_FOUND", http.StatusNotFound, "contact not found", nil)

// ErrCompanyNotFound is returned when the company does not exist.
var ErrCompanyNotFound = newError("COMPANY_NOT_FOUND", http.StatusNotFound, "company not found", nil)

// ErrTaxRuleNotFound is returned when the tax rule does not exist.
var ErrTaxRuleNotFound = newError("TAX_RULE_NOT_FOUND", http.StatusNotFound, "tax rule not found", nil)

// ErrProductCodeTaken is returned when the SKU already exists. SKUs are unique
// across the installation (equal to per company while there is one company).
var ErrProductCodeTaken = newError("PRODUCT_CODE_TAKEN", http.StatusConflict, "product code already exists", nil)

// ErrBarcodeTaken is returned when another product already uses the barcode.
// Version 1 has one barcode per product and it is unique when present.
var ErrBarcodeTaken = newError("BARCODE_TAKEN", http.StatusConflict, "barcode already used by another product", nil)

// ErrLicenceNumberTaken is returned when another company already uses the
// licence number (SIA).
var ErrLicenceNumberTaken = newError("LICENCE_NUMBER_TAKEN", http.StatusConflict, "licence number already used by another company", nil)

// ErrTaxRuleNameTaken is returned when the tax rule name already exists.
var ErrTaxRuleNameTaken = newError("TAX_RULE_NAME_TAKEN", http.StatusConflict, "tax rule name already exists", nil)

// ErrSmallestUnitRequired is returned when a product has no unit with factor 1.
// Stock, cost, and HET are kept in that unit, so the product cannot exist
// without it.
var ErrSmallestUnitRequired = newError("SMALLEST_UNIT_REQUIRED", http.StatusUnprocessableEntity, "a product needs exactly one smallest unit (conversion factor 1)", nil)

// ErrDuplicateSmallestUnit is returned when more than one unit has factor 1.
var ErrDuplicateSmallestUnit = newError("DUPLICATE_SMALLEST_UNIT", http.StatusUnprocessableEntity, "only one unit may have conversion factor 1", nil)

// ErrUnitFactorInvalid is returned when a conversion factor is not a whole
// number >= 1, or two units share a factor. Tiers are whole numbers >= 2.
var ErrUnitFactorInvalid = newError("UNIT_FACTOR_INVALID", http.StatusUnprocessableEntity, "unit conversion factors must be whole numbers, unique, and increasing", nil)

// ErrUnitNameDuplicate is returned when two rows of one product use the same unit
// (unit_id).
var ErrUnitNameDuplicate = newError("UNIT_NAME_DUPLICATE", http.StatusUnprocessableEntity, "a unit can be used only once per product", nil)

// ErrProductCategoryNameTaken is returned when another category of the company
// already uses the name (case-insensitively).
var ErrProductCategoryNameTaken = newError("PRODUCT_CATEGORY_NAME_TAKEN", http.StatusConflict, "product category name already exists", nil)

// ErrProductCategoryNotFound is returned when the category does not exist or
// belongs to another company.
var ErrProductCategoryNotFound = newError("PRODUCT_CATEGORY_NOT_FOUND", http.StatusNotFound, "product category not found", nil)

// ErrProductCategoryInactive is returned when an inactive category would be newly
// assigned to a product.
var ErrProductCategoryInactive = newError("PRODUCT_CATEGORY_INACTIVE", http.StatusUnprocessableEntity, "an inactive category cannot be assigned to a product", nil)

// ErrProductCategoryLimitExceeded is returned when a product would have more than
// MaxCategoriesPerProduct categories.
var ErrProductCategoryLimitExceeded = newError("PRODUCT_CATEGORY_LIMIT_EXCEEDED", http.StatusUnprocessableEntity, "a product can have at most 3 categories", nil)

// ErrUnitNameTaken is returned when another unit of the company already uses the
// name (case-insensitively). It concerns the unit master, not a product's rows.
var ErrUnitNameTaken = newError("UNIT_NAME_TAKEN", http.StatusConflict, "unit name already exists", nil)

// ErrUnitNotFound is returned when the unit does not exist or belongs to another
// company.
var ErrUnitNotFound = newError("UNIT_NOT_FOUND", http.StatusNotFound, "unit not found", nil)

// ErrUnitInactive is returned when an inactive unit would be newly assigned to a
// product.
var ErrUnitInactive = newError("UNIT_INACTIVE", http.StatusUnprocessableEntity, "an inactive unit cannot be assigned to a product", nil)

// ErrPriceExceedsHET is returned when a unit sells above HET times its
// conversion factor.
var ErrPriceExceedsHET = newError("PRICE_EXCEEDS_HET", http.StatusUnprocessableEntity, "selling price exceeds HET for this unit", nil)

// ErrSmallestUnitLocked is returned when the smallest unit of a product that
// already has stock movements would change.
var ErrSmallestUnitLocked = newError("SMALLEST_UNIT_LOCKED", http.StatusConflict, "the smallest unit cannot change once the product has stock movements", nil)

// ErrWarehouseNotFound is returned when the warehouse does not exist or belongs
// to another company.
var ErrWarehouseNotFound = newError("WAREHOUSE_NOT_FOUND", http.StatusNotFound, "warehouse not found", nil)

// ErrWarehouseNameTaken is returned when another warehouse of the company uses
// the name (case-insensitively).
var ErrWarehouseNameTaken = newError("WAREHOUSE_NAME_TAKEN", http.StatusConflict, "warehouse name already exists", nil)

// ErrDefaultWarehouseRequired is returned when a code path deactivates or clears
// the company's default warehouse. The default is changed only in application
// code or a migration, in one transaction.
var ErrDefaultWarehouseRequired = newError("DEFAULT_WAREHOUSE_REQUIRED", http.StatusUnprocessableEntity, "the default warehouse must stay active", nil)

// ErrRackNotFound is returned when the rack does not exist or belongs to another
// company.
var ErrRackNotFound = newError("RACK_NOT_FOUND", http.StatusNotFound, "rack not found", nil)

// ErrRackNameTaken is returned when another rack of the company uses the name
// (case-insensitively).
var ErrRackNameTaken = newError("RACK_NAME_TAKEN", http.StatusConflict, "rack name already exists", nil)

// ErrRackInactive is returned when an inactive rack would be newly assigned to
// a product.
var ErrRackInactive = newError("RACK_INACTIVE", http.StatusUnprocessableEntity, "an inactive rack cannot be assigned to a product", nil)

// ErrInternal wraps an unexpected failure. The handler maps it to
// INTERNAL_ERROR without exposing the cause.
var ErrInternal = newError("INTERNAL_ERROR", http.StatusInternalServerError, "internal error", nil)
