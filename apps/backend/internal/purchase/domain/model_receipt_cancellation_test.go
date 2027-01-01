package domain

import (
	"strings"
	"testing"
)

func TestCancelReason(t *testing.T) {
	cases := []struct {
		name, in, want string
		ok             bool
	}{
		{"trimmed", "  Salah pemasok \n", "Salah pemasok", true},
		{"200 characters", strings.Repeat("é", 200), strings.Repeat("é", 200), true},
		{"empty", "", "", false},
		{"only spaces", "   ", "", false},
		{"201 characters", strings.Repeat("a", 201), "", false},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			got, err := CancelReason(c.in)
			if got != c.want || (err == nil) != c.ok {
				t.Errorf("CancelReason(%q) = %q, %v", c.in, got, err)
			}
		})
	}
}
