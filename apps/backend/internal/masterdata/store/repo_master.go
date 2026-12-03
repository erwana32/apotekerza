package store

import (
	"time"

	"github.com/google/uuid"

	"github.com/erwana32/apotekerza/internal/masterdata/domain"
)

// masterRecordFromRow builds the shared part of a product category or a unit from
// the columns both tables have. The actor display names come from the LEFT JOIN
// against id_users and are empty on a write.
func masterRecordFromRow(
	id, companyID uuid.UUID, name string, isActive bool,
	createdAt time.Time, createdBy *uuid.UUID, createdByName *string,
	updatedAt time.Time, updatedBy *uuid.UUID, updatedByName *string,
) domain.MasterRecord {
	return domain.MasterRecord{
		ID:        id,
		CompanyID: companyID,
		Name:      name,
		IsActive:  isActive,
		CreatedAt: createdAt,
		CreatedBy: userRefFromRow(createdBy, createdByName),
		UpdatedAt: updatedAt,
		UpdatedBy: userRefFromRow(updatedBy, updatedByName),
	}
}
