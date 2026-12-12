# Private Android diagnostic preparation — 7 December 2026

Source-bound helper `scripts/prepare-debug-wrapper.mjs` prepares a separate `za.co.kasiifoodhub.staging` diagnostic wrapper. It preserves the historical `.beta` package and permanent signer. The wrapper uses existing reviewed Capacitor7.6.9 lockfiles, approved pinned icon through `prepare-beta-branding.mjs`, Android8 minimum SDK26, existing private staging URL and Access gateway navigation, and location permissions. It never generates or handles a permanent signing key.

Run only in the approved private build coordinator. Do not upload APK bytes to this public source repository. The debug signer is the build tool's ephemeral diagnostic identity; a stable future update is not promised. Do not uninstall or clear a previous installation to conceal a certificate mismatch. Live staging login/order/delivery acceptance remains separate from local regression tests.

```
node "$SOURCE/scripts/prepare-debug-wrapper.mjs" prepare "$WRAPPER" "$VERSION" "$EXACT_SOURCE"
cd "$WRAPPER"
npm ci --no-audit --no-fund
npx --no-install cap add android
npx --no-install cap sync android
node "$SOURCE/scripts/prepare-debug-wrapper.mjs" finalize "$WRAPPER/android" "$VERSION"
node "$SOURCE/scripts/prepare-beta-branding.mjs" "$WRAPPER/android"
cd android
./gradlew assembleDebug --no-daemon
```

`$SOURCE` is a clean exact-SHA checkout; `$WRAPPER` is outside that checkout. Preserve `debug-build.json`, APK SHA256, signer certificate, package/minSDK and exact-source evidence beside the private binary. The private coordinator must verify identity/signature and installation separately. Preparation is not installation or hosted acceptance.

Two focused regression tests pass, covering isolated staging/Access navigation, existing dependency pin, truthful debug evidence, version/minSDK/GPS finalization, duplicate-wrapper refusal and rejection of another package or invalid source/version.
