package domain

import (
	"strings"
	"unicode/utf8"
)

const maxCancelReasonLength = 200

// CancelReason trims the reason of a cancellation and checks it: required, at
// most 200 characters.
func CancelReason(reason string) (string, error) {
	reason = strings.TrimSpace(reason)
	if reason == "" {
		return "", ErrValidation("reason", "is required")
	}
	if utf8.RuneCountInString(reason) > maxCancelReasonLength {
		return "", ErrValidation("reason", "must be at most 200 characters")
	}
	return reason, nil
}
