# Checkout recovery and account-isolation review — 5 December 2026

This isolated repair preserves the approved visual design, pricing, Neon authentication, database records, private hosts, delivery protocol and Android identity. No live configuration or records were changed.

## Confirmed defects and repairs

1. Two tabs starting checkout at the same time could both generate a recovery key. The second tab replaced the stored key while the first tab still encrypted its journal, so the last committed ciphertext could no longer be decrypted. A deterministic Chromium regression failed with `OperationError` before the change. Key selection now occurs in one IndexedDB read/write transaction; competing tabs reuse the first stored non-extractable AES-GCM key. WebCrypto generation stays outside the transaction to avoid premature transaction closure.
2. A quotation response arriving after sign-out could recreate a cleared pending checkout containing the previous account's synthetic customer details. The existing account epoch was checked during initial restoration but not during submission. Submission now checks the epoch after quotations, journal writes and checkout responses, and discards obsolete success/error/UI work. The browser regression reproduced the previous-account recovery leak before the change.

The new tests use only synthetic values and local browser storage. They do not claim a hosted order or physical Android pass.

## Validation

- Current 81-test unit/integration/database/security suite passed, including restricted-role dispatch queue, callback replay, readiness, code party boundaries and genuine-versus-synthetic commission accounting.
- Both runtime dependency audits returned zero known vulnerabilities.
- Production frontend build passed before the final frontend-only repair; source syntax and whitespace checks pass afterward.
- The two new real Chromium regressions pass after their respective repairs. Full browser-suite results and exact source are recorded in the PR checks.

The first restricted-environment attempt could not run keytool/local HTTP tests; those checks were rerun with the required environment access. An overlapping local browser-server run caused one connection-refused attempt; the final suite starts its own local server and uses isolated fixture contexts.

## Deployment and beta gates

Existing deployed runtime remains `55d17074849dca46623d8b2da776ff60f40ec9b9`, private Pages deployment `50355211-fb53-4fbd-aaa7-e3841d819ebf`, verified successful through Cloudflare. This repair is for review and is not deployed or merged. The current QA branch before this repair is `b741ca9a5e3463f1e4e1822e4e9584166748b7e2`.

The live Kasii Worker still uses its dedicated database host/role, with dispatch, source lookup and callbacks configured. Its existing temporary Access identity expired at `2026-12-04T08:28:44Z`. Complete hosted quotation → customer order → owner acceptance → motorcycle offer → pickup code → customer code → completion/reconciliation testing therefore remains blocked. Renewal of the existing approved temporary identity and secure update of `DELIVERY_CF_ACCESS_CLIENT_ID`, `DELIVERY_CF_ACCESS_CLIENT_SECRET` and `DELIVERY_ACCESS_EXPIRES_AT` in `kasii-food-hub-api-qa` require owner action. No new identity or access bypass was introduced.

The existing protected beta APK remains `https://kasii-food-hub-neon-staging.pages.dev/downloads/Kasii-Food-Hub-private-staging-1002.apk`, package `za.co.kasiifoodhub.beta`, minimum SDK26. Its documented SHA256 is `d7481e4c91aa37c52c46fd78d22df53128e8497daf064296d2f8b6ecdb086349` and existing signer is `f629b343bbe013537fb9b475e592f6f5fe0a1c42c6e06b521e397e361d04e488`. It was not rebuilt or freshly downloaded in this session. The latest green Android CI run builds a different inspection-only `za.co.kasiifoodhub.staging` debug package and must not be distributed as a compatible beta update. Existing approved signing material must be restored securely from the owner-held backup before generating a new stable beta APK; do not create a replacement key.

Use the existing two-phone acceptance instructions. Upgrade1001→1002 without clearing data or uninstalling; verify Access/application login, guest order recovery after force-stop, denied/granted GPS, foreground/background transitions and the full synthetic motorcycle journey once hosted access is restored. Physical installation/upgrade and the complete live journey remain unverified. Beta decision: **NO-GO**.

## Final local evidence and Android build-dependency repair

The frozen-source browser run passed all16 cases, including both new regressions, process restart, lost checkout acknowledgement, GPS and live-tracking interruption. No source was edited during that final run.

A separate audit of the Android lock (which runtime-only audits do not cover) found HIGH `cross-spawn` GHSA-w3gc-668g-rf8f and LOW `minimatch` GHSA-3924-r96c-gp9w. Only those two transitive lock entries were updated to7.1.2 and11.0.10 respectively; Capacitor7.6.9, tar8.0.5, package identity and signing configuration are unchanged. The Android dependency audit now reports zero known vulnerabilities. No signed APK was generated because approved private signing material is not present in this task workspace.
