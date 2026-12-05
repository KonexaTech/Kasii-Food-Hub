# Two-phone physical acceptance — private staging only

**Do not start the delivery journey until the hosted integration gate is unblocked and passed.** The temporary service token expired on4December; renewal is pending. The current software deliberately refuses new delivery checkout while access is expired. No physical pass is claimed.

## Devices and access

- Phone1: Kasii Food Hub customer APK. Use a separate browser session on that same phone for the restaurant-owner dashboard: `https://kasii-food-hub-neon-staging.pages.dev/neon-owner.html`.
- Phone2: Konexa Delivery driver APK. Use the isolated, approved motorcycle driver.
- Both phones: Android8.0/API26 or newer, current available Android System WebView/Chrome, internet and foreground location permission. Record Android/WebView versions and app versions.
- Sign into each private hostname through founder Cloudflare Access. Application login is separate. Do not use an administrator account as the owner or driver.
- Test-account identifiers and secure setup instructions are in `/workspace/work/private-kasii-testing/ACCOUNT_ACCESS.md`. Credentials remain in the private workspace; do not paste them into chat or source. The founder may create separate personal accounts later. Konexa public signup remains intentionally disabled; a new driver must be invited through managed Auth and approved by an administrator.
- Use only the labelled synthetic test kitchen/menu. No genuine customer or financial record should be edited for this test.

## Install and upgrade

1. Record the approved names/icons: Kasii Food Hub orange/black food icon; Konexa Delivery blue/orange courier icon. Kota Connect must remain unchanged.
2. Install the signed Kasii1001 baseline, sign in through Access, start guest mode and note the app version. Do not uninstall or clear app data.
3. Install the signed Kasii1002 update over1001 from https://kasii-food-hub-neon-staging.pages.dev/downloads/Kasii-Food-Hub-private-staging-1002.apk. Confirm the same package ID `za.co.kasiifoodhub.beta`, app name/icon, Access/session data and guest order history remain. Capture the system installer result and version. If Android reports an incompatible signature, stop; do not uninstall to hide an upgrade failure.
4. For Konexa, use the previously signed version1 baseline at https://kasii-food-hub-neon-staging.pages.dev/downloads/Konexa-Delivery-Beta-previous.apk and version3 update with package ID `za.co.konexadelivery.beta` and the pinned existing signer. Repeat the in-place upgrade check. A fresh install alone does not prove upgrade compatibility.
5. Confirm both applications launch, navigate, return from background and handle denied location permission without crashing. Grant location only through the normal OS prompt. No installation/upgrade result is certified by build metadata alone.

## Customer → restaurant → motorcycle driver

1. Phone1/customer: continue as guest, choose the synthetic approved Newcastle outlet, select meal quantities/customizations and use **Use my delivery location** at the actual destination. Check the written address against the selected GPS location.
2. Review server-calculated item prices, packed weight and measured road-distance fee. The existing synthetic tariff is R15 base plus R2/km, rounded in cents by measured metres; no real payment is collected. The fixture of two850g meals with two200g extra-pap portions weighs2100g, with R150 food subtotal. The road fee varies with the actual route.
3. Confirm once. Record the order ID and total. Refresh/reopen the app and confirm the same order remains. Do not submit a new order to compensate for a slow acknowledgement.
4. Phone1/owner browser: open the same order and accept it through the owner dashboard. Confirm one Konexa job appears automatically with source Kasii, motorcycle vehicle, matching GPS, weight, fee and driver payout.
5. Phone2/driver: go available at the configured actual pickup. Capture a fresh GPS position. Confirm a Kasii offer appears; accept it. Check that repeated refreshes do not create another job or offer acceptance.
6. Owner: set preparing, then ready for collection. Pickup-code retrieval must be refused before readiness. Retrieve the actual six-digit code only after ready; do not use a static test code.
7. At pickup, give the code to the assigned driver only when handing over the synthetic package. Enter it on Phone2. One wrong attempt must not advance status. The correct code must advance pickup exactly once; replay must not create another delivery or earning.
8. Phone1/customer must show the corresponding courier progress. During transit, verify the displayed location reflects recent Phone2 GPS and disappears when it becomes stale or unavailable. A repeated old position must not be presented as current.
9. Phone2: start the delivery, travel to the actual destination, and obtain a fresh GPS reading. Phone1/customer retrieves the customer-only delivery code. The owner must not be able to retrieve that customer code.
10. Enter the actual customer code on Phone2 at handover. Verify Konexa is delivered and Kasii is completed, with matching order/job IDs and persisted notifications. Record synchronization timing; flag inconsistent state or stale progress beyond60seconds for investigation.
11. Verify the synthetic order contributes **R0 to genuine commissions/revenue reports**. The separate non-test eligible-order rule is R3 and is tested with disposable database fixtures; do not change a live synthetic order's test flag to make it generate genuine commission.

## Interruption and cancellation cases

- Lost acknowledgement: disconnect Phone1 immediately after confirming, reconnect, then use **Retry previous checkout**. Verify the same request/order is recovered and stock is reserved only once.
- Process restart: while checkout is uncertain, fully close/reopen Kasii without clearing data. It must restore the encrypted recovery journal and retry the same request. Capture evidence of the same order ID. Browser-process recovery passed automation; Android process recovery remains physical.
- Driver interruption: background/close Konexa, reopen, and verify the assigned job is recovered. Old location must expire rather than appear live. Reconnect before retrying a verification; never mark success manually.
- Before collection, cancel through the owner cancellation action. Verify remote confirmation, a single cancelled job, stopped dispatch retry and exactly one stock release. A cancellation after collection must be rejected and must not restock or rewrite delivery history.
- Quote/weight limits: request an unavailable quantity or an overweight package. Checkout must refuse it without silently reducing weight or changing the vehicle class.
- Role isolation: customer/owner/driver sessions must be denied administrator functions. Guest sessions must not read another guest's order or verification code.

## Evidence to retain

For each case, record PASS/FAIL, phone/OS/WebView/app versions, order/job IDs, timestamps and screenshots or screen recordings with verification codes/passwords hidden. Keep actual location/customer details private. Retain installation/upgrade results and any crash/error messages. Do not declare a case passed from a screenshot of the intended screen alone.

All mandatory software, hosted and physical gates must pass before a beta GO decision. No public launch is authorized.

Kasii1002 SHA256: `d7481e4c91aa37c52c46fd78d22df53128e8497daf064296d2f8b6ecdb086349`. Verify it before installation. Both versions have the pinned existing certificate.
