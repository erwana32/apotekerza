package domain

// Audit actions and entities written to id_audit_log. The action
// vocabulary is shared with identity (ADR-0010): a document or master record is
// created, updated, or deactivated, never deleted.
const (
	ActionCreate     = "create"
	ActionUpdate     = "update"
	ActionDeactivate = "deactivate"
)

// Entities owned by this module. The audit trail is queried per entity and
// entity id, so these strings are part of the history contract.
const (
	EntityProduct = "product"
	EntityContact = "contact"
	EntityTaxRule = "tax_rule"
	EntityCompany = "company"
	// EntityProductCategory and EntityUnit are the two small masters (2026-12-03).
	EntityProductCategory = "product_category"
	EntityUnit            = "unit"
	// EntityWarehouse and EntityRack are the two masters of Prompt 1.8 (2026-12-05).
	EntityWarehouse = "warehouse"
	EntityRack      = "rack"
	// EntityGeneralSettings is "Pengaturan > Umum"; its entity id is the company.
	EntityGeneralSettings = "general_settings"
)
