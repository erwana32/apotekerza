package version

import "testing"

func TestVersion_DefaultsToDev(t *testing.T) {
	if Version != "dev" {
		t.Fatalf("Version = %q, want dev", Version)
	}
}

func TestPublic_DropsTheCommitHash(t *testing.T) {
	original := Version
	t.Cleanup(func() { Version = original })

	for input, want := range map[string]string{
		"dev":                     "dev",
		"v0.1.0":                  "v0.1.0",
		"v1.0.0-rc.1":             "v1.0.0-rc.1",
		"v0.1.0-7-g3f2a9c1":       "v0.1.0-7",
		"v0.1.0-7-g3f2a9c1-dirty": "v0.1.0-7-dirty",
		"v1.0.0-rc.1-2-gabcdef0":  "v1.0.0-rc.1-2",
		"v0.1.0-dirty":            "v0.1.0-dirty",
	} {
		Version = input
		if got := Public(); got != want {
			t.Errorf("Public() for %q = %q, want %q", input, got, want)
		}
	}
}
