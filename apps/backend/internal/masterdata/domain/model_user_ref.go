package domain

import "github.com/google/uuid"

// UserRef is who created or last changed a master record. DisplayName is read
// from identity_users with the row, so a list or a detail screen can show
// "Dibuat oleh"/"Diubah oleh" without the client resolving the id. The audit log
// stays the full history; this is only the latest actor (ADR-0010).
//
// A nil UserRef means a system action (a seed or a command run without a
// session) or a row written before the columns existed.
type UserRef struct {
	ID          uuid.UUID
	DisplayName string
}
