// Package version holds the version of this build (docs/conventions/versioning.md).
package version

import "regexp"

// Version is set at build time with -ldflags "-X" (deploy/Dockerfile.backend).
// A build without it, such as `go run`, is "dev".
var Version = "dev"

var commitHash = regexp.MustCompile(`-g[0-9a-f]+`)

// Public is the version as the public health probe reports it: without the
// commit hash that `git describe` adds to a build after a tag.
func Public() string {
	return commitHash.ReplaceAllString(Version, "")
}
