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
