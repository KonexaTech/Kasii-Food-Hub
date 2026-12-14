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

## Professional application sprint

- **Before.** A slow earlier menu could replace the latest shop selection. Keyboard entry to the preview popup kept focus outside the dialog.
- **After.** The customer screen clears stale menu and cart state, ignores results from superseded requests and shows loading/empty feedback. Preview dialogs move focus inside, contain Tab, and return focus to the invoker on close.
- **Verified locally.** Both defects reproduced before repair. Build, 87 root checks, 39 Worker checks and 18 Chromium cases at each of 390px and 1280px passed after repair, including the two new regressions. These checks use mocks or disposable fixtures and do not establish hosted acceptance.
- **Configuration still required.** The read-only hosted probe still requires this app’s exact isolated QA Neon URL and kfh_worker role before a private signed APK can be accepted.
- **Branding.** [Asset inventory and standards](BRANDING.md) identifies the currently shipped assets with SHA-256. The approved inline board is visually available, but its image bytes are needed before cropping and repackaging. Current artwork and signing identities were preserved.
- **Functionality register.** [Source controls with action-level evidence](UI-VERIFICATION.tsv) starts from the prior source inventory and records unexercised declarations explicitly. The final hosted and physical suites remain open.
- **Dependency audit.** Fresh npm audit reports found zero vulnerabilities across this repository’s root, Worker and Android wrapper lockfiles that are present.

Before promoting this handover branch, review the intended deployment ref, rerun the protected acceptance workflow once its configuration is correct and compare the installed APK's signer and version with the new candidate. Use the existing [five-app physical device checklist](https://github.com/KonexaTech/Konexa-Delivery/blob/a2256ca7f9d8728b86f6705b12e39a3d999c13a9/PHYSICAL-DEVICE-TESTING.md).

[Exact-source marketplace CI](https://github.com/KonexaTech/Kasii-Food-Hub/actions/runs/49310984741) passed on commit c24807aea88e.
