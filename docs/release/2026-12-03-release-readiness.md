# Kasii Food Hub / Konexa Delivery — release readiness, 3 December 2026

**NO GO. Development is incomplete; controlled beta readiness is not certified.** Target date remains 15 December 2026, subject to every mandatory gate passing. No public launch or paid service purchase was performed.

## Private deliverables

- Kasii: https://kasii-food-hub-neon-staging.pages.dev/
- Signed inspection APK: https://kasii-food-hub-neon-staging.pages.dev/downloads/Kasii-Food-Hub-private-staging-1001.apk
- APK provenance/signature: `/downloads/artifact.json` and `/downloads/signature.txt` on that same protected hostname.
- Existing Konexa staging: https://konexa-delivery-private-staging.pages.dev/
- Kasii implementation review: https://github.com/KonexaTech/Kasii-Food-Hub/pull/21
- Delivery adapter review: https://github.com/KonexaTech/Konexa-Delivery/pull/55

Access protects the primary Kasii hostname and wildcard deployment hostnames. The founder email is allowlisted. The API Worker has public workers.dev and preview routes disabled. An unauthenticated request was denied. Authenticated download and hosted website acceptance have not been observed.

## Exact source and deployment records

| Component | Exact source | Deployment |
|---|---|---|
| Kasii website and QA API | `683c8a35d038758cbcf29ce591cd3a37daf6f2bb` | Pages `be9f7cf2-b88e-421f-b368-7fa6f043893c`, deployment successful; API upload successful |
| Signed Kasii Android wrapper | `3cf9f18c46006ad3c0970034e4fcb8dc382e9911` | Version 1001, `za.co.kasiifoodhub.beta`; loads the private website above |
| Existing Delivery website | `bb5b9ec259cc07066cd2d8689556ef2790afcada` | Existing Pages deployment `261ebbbe-758a-4629-ab58-53a024275199`; unchanged |
| Proposed Delivery adapter | `803e8ec98afaccdff2c482175d13c8b62c14b328` | Draft PR 55; not deployed |

Documentation/evidence commits after the Kasii application commit do not change the deployed source markers.

## Database results and preservation

Dedicated Kasii Neon project/branch: `polished-dew-44314985` / `br-sweet-voice-bd6rnmjd`. Its production/default branch was not migrated. Migration 014 succeeded as 20 statements in one transaction; migration015 succeeded as 24 statements in one transaction. They add catalogue, booking, quote and stock controls, preserve existing rows and leave dispatch/payment flags off.

The QA branch was initially empty. It now contains a labelled synthetic kitchen/menu, one synthetic pending collection order and synthetic catering/booking requests from the real-Neon component run. The checkout forced `test_order=true` despite submitted false values; no delivery completion was fabricated. The test stock reservation is retained. Genuine financial reporting excludes synthetic orders. No Kota/Delivery schema or order records were changed by these migrations or checks.

Delivery had seven existing Kota jobs: one assigned and six searching when inspected. No Kasii jobs were injected into that database. Candidate tests are not a live regression of an activated Kasii integration.

## Evidence actually obtained

- `npm run check`: 72 tests passed. Includes PostgreSQL-compatible database tests for quotation persistence, price/weight/customization calculation, stock, RLS, ownership and idempotency. Five guest/security tests also passed in a focused run after request-boundary changes.
- Browser fixtures: 10 cases verified across the full run and focused reruns. Guest lost-acknowledgement/reload recovery and owner packaging/hours edits passed. The full run originally passed seven cases and hit two ambiguous test selectors; both safety cases passed after correcting those selectors. The additional owner test exposed a loading race, which was fixed and retested. Auth/API responses in these UI checks were explicitly mocked.
- Delivery candidate: 133 tests passed and lint passed, including existing Kota/dispatch/API/database checks and new private Kasii transport/readiness tests.
- Real Neon: 10 checks passed using local server handlers, the restricted application role and real QA tables. These prove quotation, checkout, retry, guest isolation, tracking reads, catering/booking persistence and synthetic provenance at the database/server-code layer. See `evidence/2026-12-03-live-neon-components.json`. Hosted HTTP, Access login and provider authentication were not exercised.
- Android: release compilation succeeded; pinned certificate, APK v2 signature, minimum SDK 26, private URL and actual packaged icon pixels verified. APK SHA256 `9a96385e055b499c2d96c80cb138fa2c04e2eb6f7cbeb8e989839256398a5431`. No Firebase reference found in packaged DEX. See `evidence/2026-12-03-android-artifact.json`.
- Password-reset requests for the newly created identities returned HTTP200. Mail receipt, email verification and completed resets are unobserved.

## Mandatory gate matrix

| Gate | Current evidence | Release state |
|---|---|---|
| Guest/customer ordering and authoritative checkout | Local browser/database tests and real Neon components | Hosted acceptance open |
| Owner acceptance/preparation/delay/rejection | Existing status tests and owner settings tests | Live owner authentication/workflow open |
| Collection completion | Pending synthetic collection order created | Live completion open |
| Automatic accepted-order transfer | Source adapter foundation exists; dispatch disabled | Not implemented/activated |
| Motorcycle offers, acceptance, capacity and GPS | Existing Delivery automation tests | Live Kasii integration open |
| Secure pickup verification | Existing Delivery proof tests; readiness guard added | Kasii code retrieval/workflow integration open |
| Secure customer delivery verification | Existing Delivery proof engine | Kasii integration and live test open |
| Completed delivery and synchronized tracking | Callback foundation and local tests | Completion synchronization/live test open |
| Catering quotation and advance booking lifecycle | Local RLS/state tests; real requests persisted | Live owner quotation/confirmation open |
| R3 commission management and reports | Calculation/view excludes synthetic fixtures | Ledger posting, statements and reconciliation open |
| Authentication/password recovery | Managed identities created; reset request HTTP200 | Founder inbox/reset/sign-in verification open |
| Customer/owner/admin isolation | Local signed-identity and RLS tests; real guest denial | Hosted role/session tests open |
| Duplicate orders/dispatch | Real checkout replay tests; existing Delivery dedupe tests | Integrated dispatch replay open |
| Network interruption/recovery | Mocked lost-acknowledgement browser recovery | Durable dispatch recovery/live interruptions open |
| Kota Connect regression | Delivery candidate regression suite; existing records retained | Activated integration regression open |
| Android installation on 8.0+ | Minimum SDK 26 and packaging verified | Physical installation/login/GPS open |
| Android upgrade and stable signing | New certificate pinned | Owner backup and physical upgrade open |
| Administrator support, audit and founder-only future integration | Existing admin/role foundation; no central endpoint enabled | Full reporting/support/audit/central contract open |

These gates must not be replaced by invented delivery events or static verification codes. All genuine financial and driver payment flows remain disabled.

## Accounts and founder actions

Owner and Kasii administrator identities use separate founder-controlled Gmail aliases and have their corresponding app roles. A motorcycle-driver identity is created, awaiting password setup, registration and approval. The existing verified Delivery administrator belongs to the supplied founder email and can be reused; an additional Delivery-admin alias was created but was not added to the administrator allowlist. Existing Delivery configuration was left unchanged when secret preservation could not be established.

Secure account details and reset instructions are in the private workspace file `work/private-kasii-testing/ACCOUNT_ACCESS.md`, not this public repository. Passwords must be set through the managed reset flow; none are supplied in chat or source.

The specific 24-hour Access test token was approved by the founder. Its one-time secret was lost during a tool runtime restart before it was saved. Automatic approval review rejected rotation because the initial approval did not cover invalidating that secret. A specific rotation question is pending. The existing owner policy is retained. This prevents automated hosted acceptance until rotation is approved or the founder supplies a signed-in browser session.

GitHub Actions secret storage returned 403. The new signing key remains in the restricted workspace folder `work/private-kasii-signing`; the founder must make an owner-held secure backup before this environment is discarded and provision the documented signing secrets for future automated builds.

## Physical test instructions

1. Sign into Kasii staging through Cloudflare Access using the founder email; complete account reset/verification for each role in its own session.
2. Download the inspection APK from the protected link; compare its SHA256 above. Install `za.co.kasiifoodhub.beta` on Android 8.0 or newer and verify the icon, launch, Access login, navigation and return from background.
3. Grant foreground location permission, verify pickup/destination accuracy and denied-permission behaviour, and test interruption/reconnection with synthetic orders only. No physical delivery success is claimed by the current evidence.
4. When a higher-version APK is available with the same pinned certificate, upgrade over version 1001 and verify sessions/data remain intact. Compatibility with historical debug/staging packages is not established; the beta identity is separate.
5. Perform the driver pickup/customer-code journey only after the dispatch integration is enabled and its server gates pass. Confirm both applications show the same real synthetic test lifecycle and exclude its amounts from genuine reports.

Readiness may be certified only after the matrix is fully closed with reproducible evidence. The 15 December target is not a certification or deployment promise.
