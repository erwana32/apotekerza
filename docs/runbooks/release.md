# Release

Use this to publish a version and to deploy it to staging and then production. The rules are in `docs/conventions/versioning.md`; where the two differ, that document wins. The first release, `v0.1.0`, was tagged on 2026-12-30 (steps 1 to 3). Nothing has been deployed to staging or production yet, so steps 4 and 5 have not been run for real.

## Prerequisites

- The changes of the release are merged into `main`, and `[Unreleased]` in `CHANGELOG.md` lists them.
- Docker is running (`make check` needs no database; `make test-integration` does, run it too).
- You are the developer: only the developer creates and pushes tags.
- Before a release with new migrations reaches an installation that has real data, a backup exists (backup runbook: planned, not written yet). Do not deploy to production without one.

## Steps

Replace `X.Y.Z` with the number (the first one is `0.1.0`).

1. **Release pull request**, titled `chore(release): vX.Y.Z`, changing only:
   - `CHANGELOG.md`: rename `## [Unreleased]` to `## [X.Y.Z] - YYYY-MM-DD` and put a new empty `## [Unreleased]` above it;
   - `api/openapi.yaml`: `info.version: X.Y.Z` (then `make gen` must change nothing else).
2. Merge it, then on your machine:

   ```sh
   git switch main && git pull --ff-only
   make release-check VERSION=X.Y.Z
   ```

3. Only when it says the version may be tagged:

   ```sh
   git tag -a vX.Y.Z -m "<one line about the release>"
   git push origin vX.Y.Z
   ```

4. **Staging** (any tag, release candidates included):

   ```sh
   git switch --detach vX.Y.Z
   make version-exact
   make stg-up
   ```

5. **Production**, on the server, only for a final tag that has run on staging:

   ```sh
   git fetch --tags && git switch --detach vX.Y.Z
   make version-exact
   make prod-up
   ```

   `make prod-up` (and `make dc ENV=prod` with `up`, `build`, `run`, or `create`) stops unless the tree is clean and `HEAD` is exactly a final `vX.Y.Z` tag.

## Verify

```sh
curl -s https://<your-domain>/api/v1/health    # "version":"vX.Y.Z"
```

In the app, the sidebar footer shows `Versi vX.Y.Z` and no reload warning. Add a line to the log below.

## Deployment log

| Environment | Version | Date | Migration state (last file applied) |
|---|---|---|---|
| local dev (not staging or production) | `v0.1.0` | 2026-12-30 | `20261205100000_masterdata_add_warehouses_and_racks.sql` |

## Going back

Migrations only go forward (`docs/conventions/versioning.md`, section 7).

- If the newer migrations are compatible with the older code: check out the older tag and run `make prod-up` again.
- If they are not: do not run a down migration. Fix forward with a new `PATCH` release.
- A pushed tag is never moved or deleted.
