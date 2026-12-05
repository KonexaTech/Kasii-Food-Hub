# Kasii controlled beta implementation — 3 December 2026

Status: DEVELOPMENT IN PROGRESS. Not beta-ready. No public launch authorized.

## Implemented and verified locally

- Signed, expiring HttpOnly guest sessions, restricted to customer routes; invalid bearer tokens cannot downgrade to guests.
- Private service-binding proxy transports only the guest cookie to the API, retains Access protection, and rejects cross-site mutations.
- Catering quotations and advance booking records with idempotent submission, expiry checks, participant row-level security and guarded state transitions.
- Customer request form and restaurant quotation/calendar controls in the existing orange/cream UI; meal photo cards and categories.
- Server-only cart pricing, customization weights, stock/capacity/GPS validation and tariff calculation functions. These functions are not yet connected to checkout or dispatch.
- R3 verified eligible completion calculation and an RLS-preserving report excluding synthetic orders. Existing commission history remains unchanged; automatic ledger posting remains disabled.
- New icon authorized by founder on 3 December, replacing the previously unverified KF monogram. Photography reuses existing repository demo assets.
- Repeatable Android signing helper with certificate pinning and no fallback when partial signing configuration is present.

Validation: `npm run check` passed 67 tests on this candidate. This includes database-backed catering/booking and RLS tests using PGlite. It does not establish live staging or physical device acceptance.

## Infrastructure evidence

Existing dedicated Neon QA branch: `polished-dew-44314985` / `br-sweet-voice-bd6rnmjd`.
Migration `014_controlled_beta_catalogue.sql` applied successfully in a transaction on this branch only. Before migration: 0 shops, 0 orders, 0 menu items. Added explicitly labelled synthetic QA kitchen and menu; no Kota or Delivery records changed.

Kasii Pages Access protects the primary hostname and wildcard preview hostnames. Existing owner-only policy retained. The Kasii QA Worker initially had no bindings. It must be configured before live acceptance can be claimed.

Created managed Neon Auth owner and administrator identities using founder-controlled Gmail aliases. Password recovery and inbox verification are pending. No plaintext credentials are included here.

Created a new restricted local signing keystore at founder request. Certificate SHA256: `f629b343bbe013537fb9b475e592f6f5fe0a1c42c6e06b521e397e361d04e488`. GitHub Actions secret storage returned HTTP403 (`Resource not accessible by integration`); durable owner-held backup and Actions secret provisioning remain required. No old installation's signing compatibility has been established.

## Mandatory release gates still open

- Server-issued delivery quotations connected to authoritative checkout, stock transactions and package weights.
- Automatically dispatched accepted orders, motorcycle offers, readiness/pickup/customer-code proof, completion synchronization and network recovery demonstrated live.
- Approved owner pickup GPS/hours/menu configuration, photographs and customization management end-to-end.
- Restaurant approval, authentication/email verification/password recovery and all role boundaries tested live.
- R3 commission ledger/report reconciliation, audit/support tooling and separate founder-admin integration boundary.
- Genuine Kota Connect regression on the integrated deployment.
- Stable signed APK build, protected download, Android8+ install, permissions, foreground/background and upgrade testing on physical devices.
- Independent review of remaining security, privacy and release criteria.

Do not mark an unchecked gate PASS. Synthetic delivery events must not be invented to close a gate. No real payment collection or driver payout is enabled.

## Second implementation checkpoint

The new checkout now persists expiring server-issued quotations, recomputes prices/customizations/stock/weights under row locks, reserves stock atomically and prevents changed-request or consumed-quote replay. Guest retry details survive a tab reload; uncertain submissions reuse the original request and quotation identifiers. Browser tests demonstrated lost-acknowledgement recovery using explicitly mocked network responses; this is not a live delivery test.

Owner API/UI now manages Newcastle pickup coordinates, South African opening hours, temporary closure, package weights, available stock, category, photo links and optional extras. Updates cannot set prices, ownership or approval through these endpoints. Auth transport strips Cloudflare Access and guest cookies before forwarding to Neon; request bodies are bounded.

Migration015 is additive and targets only the dedicated Kasii QA branch. It introduces immutable checkout/dispatch quote records and stock reservation guards. It does not enable delivery dispatch, payments or commission posting. The created tariff is explicitly synthetic-only: R15 base plus R2 per kilometre of labelled straight-line GPS estimate; hypothetical driver amount R10 plus R1.50/km; 10kg and 25km limits. These are test configuration, not approved commercial road tariffs or real payouts.

Local evidence: `npm run check` passed72 tests. The five guest/security tests were also run directly after request-boundary changes. Browser coverage has ten cases: seven passed in the full run; two QA safety assertions initially had an ambiguous selector after adding the GPS button, then both passed in a focused rerun; the new owner settings test passed after fixing the loading race. The guest checkout recovery case passed after fixing session restoration. Mocked browser fixtures and database component tests must not be reported as live staging acceptance.

A signed inspection APK was compiled successfully from wrapper commit `3cf9f18c46006ad3c0970034e4fcb8dc382e9911`, version1001, package `za.co.kasiifoodhub.beta`. Certificate pin, v2 signature, Android minimum26, private URL and packaged icon pixels verified. APK SHA256: `9a96385e055b499c2d96c80cb138fa2c04e2eb6f7cbeb8e989839256398a5431`. No Firebase reference was found in packaged DEX files. Installation, Access login, location permissions, foreground/background behaviour and upgrade remain NOT_TESTED. This beta identity coexists with old staging identities; historical signing compatibility is not established.

The founder approved a specific24-hour automated Access test token. A tool runtime restart lost its one-time secret before secure persistence; no test client used it. Automatic approval review then rejected rotating it because rotation was not covered by the initial approval. A specific rotation question is pending. No alternative access bypass was introduced. The owner login policy remains in place.

Owner and administrator password-reset requests returned HTTP200 at Neon Auth. Inbox delivery, verification and completed reset have not been observed. Account setup and live authentication remain founder-dependent release gates.
