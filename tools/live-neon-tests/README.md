# Opt-in Neon component checks

These checks run repository server handlers against the dedicated Kasii QA database with the restricted `kfh_worker` role. They create and retain labelled synthetic records. They do not exercise the deployed website, Cloudflare Access, Neon Auth sign-in, restaurant acceptance or a driver delivery.

Install with `npm ci --prefix tools/live-neon-tests`. Run `node tools/live-neon-tests/checkout.mjs DATABASE_FILE PRIVATE_STATE_FILE EVIDENCE_FILE`. The database file must be a private JSON file containing `connectionString`; obtain it through the authorized Neon connection. The target guard rejects other hosts and roles. The private state file contains the resumable synthetic guest session and request identifiers; keep it outside version control with mode0600. The evidence file contains no credentials and may be shared for review.

The transport uses the official Neon WebSocket client and the shell's existing HTTPS proxy when present. It does not open an alternative public API or change Access policies. Passwords, guest cookies and signing secrets are never printed. Reuse the state file when retrying a run so checkout returns its original order.
