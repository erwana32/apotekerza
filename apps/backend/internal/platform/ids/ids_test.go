package ids

import "testing"

// TestDefaultCompanyID_IsTheDocumentedFixedID pins the literal from
// docs/modules/masterdata.md, "Default company id". The masterdata migration
// uses the same literal; its integration test proves the two stay in step.
func TestDefaultCompanyID_IsTheDocumentedFixedID(t *testing.T) {
	const documented = "0193b7a0-0000-7000-8000-000000000002"
	if got := DefaultCompanyID.String(); got != documented {
		t.Fatalf("DefaultCompanyID = %s, want %s", got, documented)
	}
	if DefaultCompanyID.Version() != 7 {
		t.Fatalf("DefaultCompanyID version = %d, want 7", DefaultCompanyID.Version())
	}
}

func TestNew_Version7AndUnique(t *testing.T) {
	seen := make(map[string]bool, 1000)
	for range 1000 {
		id, err := New()
		if err != nil {
			t.Fatal(err)
		}
		if id.Version() != 7 {
			t.Fatalf("version = %d, want 7", id.Version())
		}
		if seen[id.String()] {
			t.Fatalf("duplicate id %s", id)
		}
		seen[id.String()] = true
	}
}

func TestParse_RoundTripAndInvalid(t *testing.T) {
	id, err := New()
	if err != nil {
		t.Fatal(err)
	}
	parsed, err := Parse(id.String())
	if err != nil || parsed != id {
		t.Fatalf("Parse(%s) = %s, %v", id, parsed, err)
	}
	if _, err := Parse("not-a-uuid"); err == nil {
		t.Fatal("Parse accepted invalid UUID")
	}
}
