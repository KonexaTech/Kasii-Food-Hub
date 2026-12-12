# Managed Neon authentication compatibility repair

The private Kasii Worker still required a JWT `aud` claim that Managed Neon Auth does not promise. A valid origin-issued EdDSA session token without that claim was therefore rejected before accessing the dashboard.

Use the already verified Cake/Kota provider pattern: configured HTTPS Auth endpoint pins JWKS; the expected issuer is its origin; EdDSA, sub/iat/exp and maximum age15 minutes remain required. Foreign/path-bearing issuers, expired or missing identity claims and malformed pinned configuration fail closed. Application administrator membership remains separate from provider roles and request JSON.

New signed-token tests2/2 PASS. Affected checkout, status and saved-order SQL/RLS tests3/3 PASS. Full exact-source regression/CI must be collected before readiness. No UI, pricing, identity-provider migration or authentication bypass is included.

Private test-account provisioning was performed only for the three owner-authorized addresses after confirming they did not exist on the separate Kasii QA Auth branch. Provider-created users have no password and remain unverified. Only the designated administrator receives application administrator membership; the other two remain ordinary users. No existing account or password was reset. Normal provider email verification and password setup are still required; successful login and hosted motorcycle acceptance are NOT claimed.

On the protected staging account screen, use the already existing Send verification code / Verify email controls, then Reset existing account password for first password setup. Keep all codes and reset links in the user's mailbox/browser; never send them to Git or logs. The provider requires verified email for sign-in and revokes sessions on password reset. No email-verification setting was relaxed.
