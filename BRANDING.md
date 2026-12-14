# Kasii Food Hub branding handover

The founder's approved reference is the five-tile board provided on 14 December 2026. Target: Black and amber tile with a covered serving dish. Preserve the visual composition, wordmark, KonexaTech identity and colours. The board was visible inline. Its original pixel data was unavailable to the repository tooling. These hashes identify the **current build assets**; no board extraction or permanent replacement was performed.

## Current asset inventory

Manifest references resolve locally. The PNG dimensions match their manifest declarations.

| Path | Pixels | SHA-256 |
|---|---|---|
| `manifest.json` | — | `e57c0fe04b901d7334990e36097d105e55c0d83603e6edd09ea62764e8906286` |
| `icon.png` | 1254 × 1254 | `8e2775c52a42dd1f6e2b232889f3530cc89997a657b63276a1f943add6aae411` |
| `icon.svg` | — | `4c8bb6f9a5afeb65c40ebb8ba8670a75bf16b09f3aba89dc31ca1a6e418cbe8d` |
| `scripts/prepare-beta-branding.mjs` | — | `8d98d6c5826d155f0f8285118d8a3228de64a8684ecaf7095f24ef7b81c92c96` |
| `.github/workflows/android-device-qa.yml` | — | `ac14f46c9ab5ad18615664e9b2373e62e88b4e49f59538f34a42d8ecb9c39ca2` |

The web manifest uses icon.png. The beta branding script and staging workflow package existing branding; verify both before distribution.

## Permanent update procedure

1. Obtain the original board as a downloadable image, or save the displayed board losslessly and import that file. Crop the assigned tile directly, keep a byte-preserved crop as the master, and record board and crop SHA-256. Retain the text, palette and artwork. Avoid redrawing or changing the visual identity.
2. Derive manifest PNGs at 192 and 512 pixels, favicons at 16 and 32 pixels, and a separate maskable version with all important detail in the safe area. Keep the master separate from the generated files.
3. Derive Android legacy and round PNGs at 48, 72, 96, 144 and 192 pixels. Prepare adaptive foreground/background resources with the foreground identity inside the safe area. Verify the rendered splash across Android versions. Review the results at actual launcher size before removing files.
4. Wire the approved master into the existing build paths together. Verify the web manifest, favicon and splash. Inspect the built APK resources, package ID, certificate and version before private distribution. Remove an old asset only after checking its uses across the retained app variants.
