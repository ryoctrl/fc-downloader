#!/usr/bin/env bash
# Check that a macOS .dmg is ready to hand out: the app inside is signed with a
# Developer ID Application certificate, runs with the hardened runtime, and
# carries a stapled notarization ticket that Gatekeeper accepts.
#
# The release workflow runs this on every macOS build. macOS only.
# Usage: scripts/verify-mac-release.sh release/fc-downloader-x.y.z-universal.dmg
set -euo pipefail

dmg=${1:?usage: verify-mac-release.sh <path to .dmg>}
mnt=$(mktemp -d)
trap 'hdiutil detach "$mnt" -quiet || true; rmdir "$mnt" 2>/dev/null || true' EXIT
hdiutil attach "$dmg" -nobrowse -readonly -quiet -mountpoint "$mnt"

app="$mnt/fc-downloader.app"

# The Tailscale sidecar is a separate executable under Resources/, so its own
# signature is checked too: notarization rejects the app if it is unsigned.
for target in "$app" "$app/Contents/Resources/tsnet/fc-tsnet"; do
  echo "== ${target#"$mnt"/}"
  codesign --verify --deep --strict "$target"
  info=$(codesign --display --verbose=2 "$target" 2>&1)
  grep '^Authority=Developer ID Application: ' <<<"$info" >/dev/null || {
    echo "error: not signed with a Developer ID Application certificate" >&2
    exit 1
  }
  grep -E '^CodeDirectory .*flags=.*runtime' <<<"$info" >/dev/null || {
    echo "error: the hardened runtime is off" >&2
    exit 1
  }
done

echo "== notarization"
xcrun stapler validate "$app"
spctl --assess --type execute --verbose=2 "$app"
echo "ok: $(basename "$dmg") is signed and notarized"
