# Kasii Food Hub staging handover

Updated 14 December 2026. Application evidence below is pinned to `783650103e5639db40d8313a5701808ee07d37ab` on `qa/kasii-branded-icon-20261124`. The handover commit is separate from the application and release refs.

## Evidence and decision

- [Marketplace CI](https://github.com/KonexaTech/Kasii-Food-Hub/actions/runs/49015065199) passed. [Android CI](https://github.com/KonexaTech/Kasii-Food-Hub/actions/runs/49015065185) passed APK identity, signature and provenance. The workflow skipped artifact upload on this public repository. A distributable private owner-signed APK is unverified.
- [Read-only QA credential and restricted DB role check](https://github.com/KonexaTech/Kasii-Food-Hub/actions/runs/49015974820) failed at its connectivity step. Obtain the safe error before changing settings.

- The handover branch updates the Worker toolchain to Wrangler 4.171.0 with ws 8.23.1, resolving GHSA-37g9-w4hg-h9qr. Frozen install, zero-finding audit, Worker dry run and 39 Worker tests passed.
- Local frontend/root checks passed 87 tests and the build. The same 16 browser scenarios passed at both 390px and 1280px. Install Worker dependencies before the root checks, which import Worker modules.

**Physical-device readiness remains open.** Existing UI automation covers representative journeys. An exhaustive action-by-action audit across all roles and viewports is still pending. Treat build, local fixture, hosted and physical evidence as separate checks.

## Exact continuation

1. Diagnose the existing no-write workflow output from qa-role-connectivity.yml. Check the repository bindings named NEON_DATABASE_URL and CLOUDFLARE_API_TOKEN by presence and scoped authentication only. Confirm the exact isolated Neon QA branch and restricted Worker role.
2. Use `npm ci`, `npm run check`, `npm run build`, `npm --prefix worker run check`, and `npm run test:e2e`. Use Chromium via CHROMIUM_PATH when installed. The browser fixture does not establish hosted credential or account readiness.
3. Preserve the public-repository artifact guard. Use the approved private distribution channel with the owner signer. Independently verify package, certificate, API 26 and fresh install before testing TEST checkout, menu editing, business approval and courier tracking.

Inspect managed cloud connectivity and credential metadata again if settings change. An HTTP 403 from the repository Secrets API prevents metadata readback. Use guarded CI or permitted management-plane checks to distinguish credential absence from authorization and network denial. Record only sanitized outcomes and exact source/run IDs. Do not expose secret values, change production or bypass distribution guards.

## Final blocker sprint

The existing read-only connectivity job now emits a fixed safe GitHub annotation on failure. A no-credential local test verified it reports the missing binding name and exits before any network request. Hosted connectivity and owner-signed distribution still require an actual pass.

[UI control inventory](UI-CONTROLS.tsv) lists source declarations and bindings, with file and line references. It includes legacy markup and dynamic control factories. Counts are source entries, not executed actions. Use the existing browser suites and controlled device checks for runtime role coverage.

## Verified sprint outcomes

The [read-only QA probe](https://github.com/KonexaTech/Kasii-Food-Hub/actions/runs/49302906795) rejected the existing NEON_DATABASE_URL before attempting network or checking the Cloudflare token. Confirm PostgreSQL URL format, the exact isolated `EXPECTED_NEON_HOST` from worker/wrangler.jsonc (direct or matching pooler) and the existing `kfh_worker` role for database `neondb`. The repository owner must compare these in the approved store and correct only the mismatched repository binding. Do not reuse another app's database credentials or an owner connection. Run the read-only probe again before the approved private signing process.
