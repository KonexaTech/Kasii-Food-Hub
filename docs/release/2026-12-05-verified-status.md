# Kasii Food Hub / Konexa Delivery — verified status,5December2026

**Beta decision: NO GO. The complete hosted delivery journey has not passed.**

One equal-weight check per functional requirement in sections1–7 of the latest brief; PASS=1, every other status=0, no partial credit. Integration uses its9 explicitly listed requirements. Beta acceptance uses13 mandatory test groups plus physical installation and upgrade. These are evidence-coverage percentages, not certification.

| Measure | Passed / total | Verified coverage |
|---|---:|---:|
| overall development | 32/45 | 71.1% |
| integration | 4/9 | 44.4% |
| beta acceptance | 4/15 | 26.7% |

The earlier65% figure was an estimate. This fixed checklist uses explicit requirement counts; it is not directly comparable to an undocumented estimate. No96% claim is made.

## Current deployments and merges

- Kasii deployed source: `55d17074849dca46623d8b2da776ff60f40ec9b9`; Pages `50355211-fb53-4fbd-aaa7-e3841d819ebf`, successful. API marker matches.
- Kasii PR22 (encrypted process-restart recovery) merged into QA as `55d17074849dca46623d8b2da776ff60f40ec9b9` after all checks passed.
- Kasii PR21 merged into QA as `99438924d6d46d1ae77f78d2e037206fe64145d5` after all checks passed.
- Konexa deployed/merged source: `ff7cb26844301c8b523d1063cd9cfb962587138d`; Pages `89d6c4b5-65d1-45f7-a923-1e5efb299fb8`, successful. PR55 merged after real PostgreSQL/browser/container CI passed.
- These are private QA/staging changes; production/default application releases were not launched.

## What changed

Unsupported Cloudflare `redirect:error` caused the immediate routing TypeError. Road and delivery HTTP clients now use manual redirects and reject non-success responses, with a regression test proving source/Access credentials do not follow a redirect. Temporary private delivery access now fails closed before expiry, including direct quotation/checkout and background dispatch.

Existing cancellation tombstones, stock release, measured road quotation/cache, authentication repair, pinned local SDK, role setup and fresh courier tracking are retained. Kasii migrations019/020 applied as30 statements in one transaction. Delivery migration008 adds only the Kasii cancellation table and restricted-role grants.

## Verification evidence

-81 automated Kasii tests passed; focused checkout/security checks passed after the final expiry change.
-14 browser tests passed, including GPS capture, live-tracking interruption, code-display preservation and checkout reload recovery.
-136 Delivery tests and lint passed; PR55 CI also passed actual PostgreSQL multi-connection dispatch/proof/recovery, browser, dependency audit and container checks.
-14 prior hosted guest/download checks;6 prior source transport checks;10 prior real-Neon component checks. These occurred on3December and do not establish a fresh full delivery pass on5December.
-Four real role sign-ins passed; actual email OTP and reset flows completed through isolated password-protected test mailboxes. Public Konexa signup stayed disabled.
-The hosted journey passed role isolation, restaurant approval, owner menu/GPS configuration and driver registration/approval, then failed at road quotation before creating an order. Its immediate TypeError is repaired but the hosted journey has not been rerun.

## Essential current block

The approved test service token expired4December2026 at08:28:44UTC. No renewal was performed without approval. The requested24-hour renewal/rotation and secure update of the two Kasii Worker Access secrets is pending. Founder Access policies remain unchanged. Delivery now deliberately fails closed while the token is expired.

The next step after renewal is to resume `tools/hosted-delivery-journey.mjs` using the saved private state, then verify acceptance, transfer, offers, actual generated codes, completion, location, reconciliation and recovery. No new shop/driver should be recreated.

Physical installation/upgrade and GPS/background behaviour require founder devices. GitHub Actions secret storage previously returned403; the existing signing key remains securely in the workspace and needs an owner-held backup before that workspace is discarded.

## Requirement-by-requirement status

| ID | Section | Requirement | Status | Evidence / limitation |
|---|---|---|---|---|
| R01 | Audit | Inspect current repositories, branches, PRs, CI and staging | PASS | PR21 and PR55 provider snapshots; deployed SHA records below |
| R02 | Audit | Compare against existing Kota Connect | PASS | Read-only review of Kota release/side-by-side-beta-20261202: guest authorization, manual redirects, HMAC source transport, location freshness and role boundaries |
| R03 | Audit | Repair missing functionality and integration failures | BLOCKED | Known redirect defect repaired and deployed; complete hosted retest requires expired-token renewal |
| R04 | Audit | Preserve working functionality | PASS | 81 Kasii tests; 136 Delivery tests and CI PostgreSQL/browser/container regression; no production configuration changed |
| R05 | Customer | Area selection and approved food outlets | PASS | 14 hosted guest/download checks; real synthetic outlet approval |
| R06 | Customer | Menus, prices and quantities | PASS | Authoritative checkout database suite and real-Neon components |
| R07 | Customer | Cart and checkout without compulsory registration | PASS | Hosted guest checkout, server total, immutable retry and cross-guest isolation checks |
| R08 | Customer | Collection and delivery options | BLOCKED | Collection verified in component tests; delivery currently fails closed because test access expired |
| R09 | Customer | GPS location capture | PASS | 14-case browser suite includes customer geolocation capture with emulated GPS; real owner pickup configuration |
| R10 | Customer | Automatic package weight | PASS | Hosted quote 1050g including customization; unit tests cover quantities/options/capacity |
| R11 | Customer | Accurate delivery quotations | FAIL | Last hosted attempt failed before order creation. Immediate TypeError traced to unsupported redirect:error; fixed to manual, but live retest blocked |
| R12 | Customer | Live order and delivery tracking | BLOCKED | Pending order reads passed; fresh-location guards and UI retry/clear tests passed; moving/completed courier lifecycle awaits live journey |
| R13 | Owner | Secure owner login and password recovery | PASS | Actual verified owner UI sign-in; actual emailed password-reset completion on dedicated test account |
| R14 | Owner | Shop profile and menu management | PASS | Hosted synthetic owner configures approved shop/menu/weights/hours |
| R15 | Owner | Pickup location configuration | PASS | Hosted owner settings save synthetic Newcastle pickup GPS |
| R16 | Owner | Order acceptance and rejection | BLOCKED | Signed-identity/RLS state tests pass; live owner dashboard acceptance awaits a delivery order |
| R17 | Owner | Preparing, delayed, ready and completed statuses | PASS | Database transition guards, collection proof completion and callback completion fixtures pass |
| R18 | Owner | Automatic accepted delivery transfer | BLOCKED | Atomic queue, leases, tombstones and retries implemented/tested; no hosted Kasii delivery job created |
| R19 | Integration | Reuse the shared Konexa platform | PASS | Existing private Konexa project/database and source-scoped adapter deployed; no replacement platform |
| R20 | Integration | Motorcycle delivery support | PASS | Real synthetic motorcycle driver registered/approved; source-to-vehicle constraints tested for Kota/Kasii/Cake |
| R21 | Integration | Automatic transfer without manual intervention | BLOCKED | Acceptance trigger, waitUntil drain and five-minute scheduler configured; positive hosted transfer not yet observed |
| R22 | Integration | Pickup/destination GPS, weight, distance, fee and payout payload | PASS | Immutable source snapshot contract and database tests; authenticated private-source transport checks |
| R23 | Integration | Driver assignment and offer acceptance | BLOCKED | Engine/SQL tests pass; hosted offer and acceptance require successful transfer |
| R24 | Integration | Secure pickup and customer codes | BLOCKED | Random expiring codes, attempt limits and role isolation tested; hosted assigned-driver verification not yet run |
| R25 | Integration | Synchronized delivery statuses | BLOCKED | Signed sequence/job-pinned replay-safe callbacks tested; completed hosted lifecycle unverified |
| R26 | Integration | Duplicate transfer/delivery prevention | PASS | Unique source/order association, transactional retries, proof lifecycle and single-earnings tests |
| R27 | Integration | Network interruption and restart recovery | BLOCKED | Checkout replay/reload and leased dispatch recovery fixtures pass; live integrated interruption/restart test remains open |
| R28 | Administrator | Secure administrator authentication | PASS | Actual Kasii and Delivery administrator sign-in with verified test identities |
| R29 | Administrator | Shop approval and rejection | PASS | Hosted application approval; rejection/role checks in regression suite |
| R30 | Administrator | Order and delivery monitoring | PASS | Admin/owner monitoring endpoints tested under signed identities/RLS; full live delivery remains a separate gate |
| R31 | Administrator | R3 per completed eligible non-test order | PASS | Isolated genuine fixture posts exactly one300c entry; duplicate completion does not repost |
| R32 | Administrator | Accurate financial records and audit logs | PASS | Append-only ledger/audit and immutable completed financial facts tested; secret values excluded from audit |
| R33 | Administrator | Exclude synthetic orders from genuine reporting | PASS | Server forces test_order=true; QA contains zero genuine orders/commissions; synthetic-completion fixture posts no genuine commission |
| R34 | Infrastructure | Existing separate Kasii Neon database | PASS | Only project polished-dew-44314985 / QA br-sweet-voice-bd6rnmjd migrated |
| R35 | Infrastructure | Private Cloudflare staging | PASS | Primary/wildcard Access protection retained; API workers.dev and preview URLs disabled |
| R36 | Infrastructure | No Firebase | PASS | No Firebase introduced; existing signed APK DEX scans found no Firebase references |
| R37 | Infrastructure | R0 additional spending | PASS | No purchase/subscription/paid resource provisioned; existing hosting and free synthetic mailbox/routing APIs used |
| R38 | Infrastructure | Database isolation | PASS | Pinned host/role guards; restricted-role RLS tests; separate Delivery database |
| R39 | Infrastructure | Protect credentials, tokens and customer data | PASS | Mode0600 private credentials; no secret values in repository; HMAC/Access boundaries; manual redirects; expired-token guard |
| R40 | Infrastructure | Preserve Kota, Cake and existing Delivery functionality | PASS | 136 Delivery regression tests and CI real-PostgreSQL/browser checks; changes source-scoped to Kasii; no Cake/Kota credentials replaced |
| R41 | Android | Preserve premium Kasii design | PASS | Existing premium CSS/photographic meal assets retained; no redesign |
| R42 | Android | Approved orange-and-black icon | PASS | Pinned source hash and packaged APK pixel equality verified |
| R43 | Android | Android8.0 and newer compatibility | PENDING PHYSICAL VERIFICATION | Manifest minimum SDK26 and package verification passed; physical device/WebView behaviour untested |
| R44 | Android | Signed installable private-staging APK | PENDING PHYSICAL VERIFICATION | Version1002 release compilation and v2/v3 signatures passed; new hosted download and physical installation remain unverified |
| R45 | Android | Stable signing material for updates | PASS | Existing keystore/alias/certificate retained; no replacement key generated |

## Mandatory beta release gates

| Gate | Status | Evidence / limitation |
|---|---|---|
| Customer checkout | PASS | 14 hosted guest checks |
| Shop-owner acceptance | BLOCKED | Blocked before delivery checkout/acceptance |
| Automatic delivery transfer | BLOCKED | No hosted Kasii job yet |
| Motorcycle assignment | BLOCKED | No hosted offer yet |
| Pickup code | BLOCKED | Assigned-driver hosted test open |
| Customer delivery code | BLOCKED | Assigned-driver hosted test open |
| Complete delivery lifecycle | BLOCKED | Hosted journey stopped before order creation |
| Customer delivery tracking | BLOCKED | Transit/completion live test open |
| Commission recording/reconciliation | BLOCKED | R3 fixture passes; live synthetic completed-order exclusion still open |
| Authentication/password recovery | PASS | Four real role logins and actual reset emails |
| Integrated network/restart recovery | BLOCKED | Component/replay tests pass; integrated live failure test open |
| Duplicate prevention | PASS | Hosted checkout replay and database unique-source/proof tests |
| Kota/Delivery regression | PASS | 136 tests and GitHub real PostgreSQL/browser/container checks |
| Android physical installation | PENDING PHYSICAL VERIFICATION | Founder device required |
| Android physical upgrade | PENDING PHYSICAL VERIFICATION | Founder device required |

## Data preservation

Kasii currently has2pending synthetic orders, zero genuine orders, zero genuine commissions and zero queued deliveries. No Kasii job exists in Delivery. The latest Delivery read shows1assigned,6searching and1historically cancelled Kota job. The cancellation audit is `operator_cancelled` on3December and has no Kasii actor; no historical record was deleted or rewritten to force baseline counts. This is not a substitute for the outstanding live activated integration regression.

## Private links

- Kasii: https://kasii-food-hub-neon-staging.pages.dev/
- Konexa: https://konexa-delivery-private-staging.pages.dev/
- Kasii signed APK: https://kasii-food-hub-neon-staging.pages.dev/downloads/Kasii-Food-Hub-private-staging-1002.apk
- Konexa signed APK: https://kasii-food-hub-neon-staging.pages.dev/downloads/Konexa-Delivery-Beta.apk

Downloads require founder Access. Existing artifacts and signing keys were preserved. A version-only Kasii1002 build was necessary to provide a real in-place upgrade candidate over1001; native design/configuration/icon are unchanged. Kasii package `za.co.kasiifoodhub.beta`, version1002, minSDK26, APK SHA256 `d7481e4c91aa37c52c46fd78d22df53128e8497daf064296d2f8b6ecdb086349`. Version1001 remains the baseline. New1002 build/signature/icon checks passed locally; its new authenticated HTTP download has not been retested because the test token expired. Konexa package `za.co.konexadelivery.beta`, version3, minSDK26, APK SHA256 `6c93f0114214ae8ffbce508e6dae5a54d94a4152bcbf8eb73f696b8992e31696`. Original orange/black and blue/orange packaged icon pixels and pinned signatures were verified.

See `2026-12-05-two-phone-test.md` for physical steps.

## Restart and APK checkpoint

PR22 fixes the difference between a page reload and a full process restart. Pending requests now persist in encrypted IndexedDB with a non-extractable AES-GCM key. The non-secret guest-mode marker persists; tokens are not stored in the journal. Confirmation waits for storage, and account changes clear recovery. A persistent Chromium profile was closed and reopened; retry reused the exact original request and recovered the same order. This browser-process result is distinct from physical Android force-stop/upgrade testing.

Kasii1002 uses the existing certificate `f629b343bbe013537fb9b475e592f6f5fe0a1c42c6e06b521e397e361d04e488` and official icon hash `8e2775c52a42dd1f6e2b232889f3530cc89997a657b63276a1f943add6aae411`. V2/V3 signatures, minSDK26, package/version, private target URL, no Firebase DEX references and packaged icon pixel equality passed. See `evidence/2026-12-05-kasii-android-1002.json`. Installation and upgrade remain PENDING PHYSICAL VERIFICATION.

Protected upgrade baselines: `/downloads/Kasii-Food-Hub-private-staging-1001.apk` and `/downloads/Konexa-Delivery-Beta-previous.apk`. Latest Konexa remains version3 under its existing signer. New assets were uploaded only when their hashes changed; working native functionality was preserved.

## Exact verification sources

- Kasii81-test run: `kasii-durable-recovery-check.log` in the execution workspace;14-browser run: `kasii-process-restart-browser.log`. PR22 checks passed on `2397cf4d48d5b42dbf8725b3fa4b8e9402890412`; merged tree `55d17074849dca46623d8b2da776ff60f40ec9b9` is deployed.
- Delivery136-test/lint run: `delivery-cancellation-check.log` / `delivery-cancellation-lint.log`; full PostgreSQL/browser/container CI run `47137786556` passed before PR55 merge.
- Actual role sign-ins: `evidence/2026-12-03-live-role-sign-in.json`. Partial hosted journey: `evidence/2026-12-03-delivery-journey-partial.json`.
- Kasii owner recovery on5December used its real controlled-inbox reset email; `kasii-live-password-recovery.log` records successful reset. Verification codes, reset tokens, passwords and browser sessions are retained only in private mode0600 workspace files and are not in this report.

The per-requirement status file and percentages deliberately keep unverified hosted integration cases BLOCKED/FAIL despite passing component tests. No96% or beta-ready assertion is made.
