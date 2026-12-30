# Versioning and releases

One version number for the whole system, set by a git tag. This document is the rule; the release steps are in the release runbook (`docs/runbooks/release.md`.

- **Status:** Implemented (Prompt 1.9); the first tag, `v0.1.0`, was made on 2026-12-30. Decided by the developer on 2026-12-02: one app-wide version by git tag; tagging starts after Phase 1 is finished (first tag `v0.1.0`); nothing is tagged before that.
- **Also decided on 2026-12-02:** `GET /api/v1/health` is public and returns the tag string as `version` (nothing else about the build); "Tentang" is an entry in the account menu of the top bar (**changed on 2026-12-30:** the developer moved the version to the sidebar footer, see section 3). Reconsider the first if the server is ever exposed beyond the pharmacy network.
- **Scope:** backend, web app, `api-client`, the API contract, and the database schema ship and are numbered together. Documents are not versioned (git history and ADRs are their history).

## 1. One number, one source

1. The version is `MAJOR.MINOR.PATCH` ([Semantic Versioning](https://semver.org)), written with a leading `v` in the git tag: `v0.1.0`.
2. The **git tag on `main` is the only source of truth.** No other file decides the version:
   - `apps/web/package.json`, `packages/api-client/package.json` and other private package files keep `0.0.0` and are never edited for a release.
   - `api/openapi.yaml` `info.version` is the one exception: it is set to the release number in the release commit (section 5) so the contract file always says which release it belongs to. The release check compares it with the tag.
3. A build gets its version from `git describe --tags --match 'v*' --dirty --always`:

| Build | Version string | Meaning |
|---|---|---|
| Exactly on a release tag, clean tree | `v0.1.0` | A release. Only this form may go to production |
| After a tag | `v0.1.0-7-g3f2a9c1` | 7 commits after `v0.1.0`; a development or staging build |
| Uncommitted changes | `...-dirty` | A local build; never deployed |
| No tag reachable | `dev` | Before the first tag, or a build outside git |

`scripts/version.sh` runs `git describe` without `--always`, so a build with no reachable tag is `dev` and never a bare commit hash. The health probe and the sidebar footer leave out the `-g<hash>` part of a build after a tag (`v0.1.0-7`).

## 2. How to choose the next number

Before `v1.0.0` the system is in initial development: anything may change between MINOR versions, and breaking changes are allowed (they must still be recorded, section 4).

| Part | Increase when | Examples |
|---|---|---|
| `MAJOR` | From `v1.0.0` on: a change that breaks the API for the web app or needs a manual data step | A removed or renamed API field, a migration that needs a maintenance window |
| `MINOR` | A phase or slice that adds something a person can use, new endpoints, or new migrations | Phase 1 finished; master categories and units (Prompt 1.7) |
| `PATCH` | Fixes only: no new feature, no API change, no schema change | A wrong rounding, a wrong label, a dependency security fix |

- **`v1.0.0` is the go-live release** (Phase 8). Before it, release candidates are tagged `v1.0.0-rc.1`, `v1.0.0-rc.2`, ... and are used for the staging dry run and the data import test.
- **Planned numbers:** `v0.1.0` when Phase 1 is finished, then one `MINOR` per finished phase (`v0.2.0` Phase 2 walking skeleton, `v0.3.0` Phase 3, and so on). A phase may ship several `MINOR` versions when its slices are useful on their own. This is a plan, not a rule: the developer decides at each tag.
- A pre-release tag (`-rc.N`) is never promoted by editing it: the next candidate or the final tag is a new tag.
- **Never move or delete a pushed tag.** A wrong release is fixed by a new `PATCH`.

## 3. Where the version is visible

From Prompt 1.9 on:

- **Backend:** `internal/platform/version` holds `Version` (default `dev`), set at build time with `-ldflags "-X ..."`. The server logs it at start, and `GET /api/v1/health` returns it as `version` (the tag string only: no commit hash, no machine details).
- **Web:** the build receives `APP_VERSION` and shows it in a small, quiet place the user can find (the footer of the sidebar; decided by the developer on 2026-12-30) so a problem report can name it. It is the same string as the backend's.
- **Images:** the Docker images carry the label `org.opencontainers.image.version`.
- **Make:** `make version` prints the version a build would get; `make version-exact` fails unless the tree is clean and `HEAD` is exactly a release tag. Production builds use `version-exact`.

## 4. Changelog

`CHANGELOG.md` at the repository root, newest first, in English, following the plain "Keep a Changelog" layout:

- `## [Unreleased]` collects entries while work merges. Closing a phase or slice adds its lines here (see `docs/README.md`, "Closing a phase").
- A release moves them to `## [0.1.0] - YYYY-MM-DD` and keeps these headings, each only when it has something to say: **Added**, **Changed**, **Fixed**, **Breaking changes**, **Migrations**.
- **Migrations** always names the last migration file of the release and lists the new ones.
- **Breaking changes** names every API field, route, permission, or behaviour that changed incompatibly, and what a person or client must do.
- One line per change, written for a person ("Products can now have several categories"), with the PR number.

## 5. Releasing

The steps are in the release runbook. In short:

1. A **release pull request** titled `chore(release): vX.Y.Z` changes only `CHANGELOG.md` (the Unreleased section becomes the release section) and `api/openapi.yaml` `info.version`. `make gen` must produce no other change.
2. After the merge, on `main`: `make release-check VERSION=X.Y.Z`. It fails unless the tree is clean, `main` equals `origin/main`, the changelog has the section with today's or an earlier date, `info.version` equals the version, the tag does not exist yet, and `make check` passes.
3. **The developer** creates the annotated tag and pushes it: `git tag -a vX.Y.Z -m "<one line>"` then `git push origin vX.Y.Z`.
4. Deploy: staging may run any tag, including release candidates; **production runs only a final (non-`-rc`) tag** that has run on staging first. The version that runs in each environment is written in the runbook's deployment log.

## 6. Authority

- Only the developer creates and pushes tags. Agents never run `git tag` to create one, never push (`AGENTS.md`), and never edit a pushed tag. An agent may prepare the release pull request and run `make release-check`.
- Agents add `[Unreleased]` lines as part of closing a phase; they never invent a release number.

## 7. Rollback and the database

Migrations only go forward and are never edited (`docs/conventions/naming.md`, migrations). Going back to an older tag in production therefore works only when the newer migrations are compatible with the older code. Rules:

- Before deploying a release that has new migrations, take a backup (runbook).
- A breaking schema change is done in two releases: first add the new shape and keep the old one working (expand), then remove the old shape in a later release (contract). The first release says so under **Migrations**.
- If a release must be undone and its migrations are not compatible with the older code, the fix is a new `PATCH` release, not a down migration.

## Changing this document

A change to the numbering, the tag rules, or the release steps updates this document, the release runbook, and `scripts/check-release.sh` together (`docs/README.md`, "Keeping documents current").
