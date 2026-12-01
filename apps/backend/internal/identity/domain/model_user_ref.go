package domain

import "github.com/google/uuid"

// UserRef is who created or last changed a row. DisplayName is read from
// identity_users with the row, so a list or a detail screen shows "Dibuat oleh"
// / "Diubah oleh" without resolving the id itself. The audit log stays the full
// history; this is only the latest actor (ADR-0010).
//
// A nil UserRef means a system action (the builtin seed, or a command run
// without a session) or a row written before the columns existed.
type UserRef struct {
	ID          uuid.UUID
	DisplayName string
}
