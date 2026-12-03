package httpapi

import (
	"github.com/erwana32/apotekerza/internal/masterdata/domain"
	"github.com/erwana32/apotekerza/internal/platform/http/gen"
	openapi_types "github.com/oapi-codegen/runtime/types"
)

func toAPIProductCategory(entry domain.ProductCategory) gen.ProductCategory {
	return gen.ProductCategory{
		Id:        openapi_types.UUID(entry.ID),
		Name:      entry.Name,
		IsActive:  entry.IsActive,
		CreatedAt: entry.CreatedAt,
		CreatedBy: toAPIUserRef(entry.CreatedBy),
		UpdatedAt: entry.UpdatedAt,
		UpdatedBy: toAPIUserRef(entry.UpdatedBy),
	}
}

// toAPICategoryRefs maps a product's categories to the API shape. The list is
// never nil: a product without categories shows an empty array.
func toAPICategoryRefs(categories []domain.CategoryRef) []gen.ProductCategoryRef {
	refs := make([]gen.ProductCategoryRef, 0, len(categories))
	for _, category := range categories {
		refs = append(refs, gen.ProductCategoryRef{Id: openapi_types.UUID(category.ID), Name: category.Name})
	}
	return refs
}
