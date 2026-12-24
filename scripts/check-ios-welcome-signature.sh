#!/usr/bin/env bash
set -euo pipefail

tempdir=$(mktemp -d)
trap 'find "$tempdir" -depth -delete' EXIT
/usr/bin/ditto -x -k "$1" "$tempdir"
shopt -s nullglob
apps=("$tempdir"/Payload/*.app)
test "${#apps[@]}" -eq 1
/usr/bin/codesign -d --entitlements :- "${apps[0]}" > "$tempdir/entitlements.plist"
test "$(/usr/libexec/PlistBuddy -c 'Print :application-identifier' "$tempdir/entitlements.plist")" = XZSSM34MU6.ai.agenticwellness.app
domains=$(/usr/libexec/PlistBuddy -c 'Print :com.apple.developer.associated-domains' "$tempdir/entitlements.plist")
grep -Eq '^[[:space:]]*applinks:agenticwellness\.ai[[:space:]]*$' <<< "$domains"
grep -Eq '^[[:space:]]*applinks:www\.agenticwellness\.ai[[:space:]]*$' <<< "$domains"
echo 'Firma y dominios de Vita by Antares verificados en el IPA.'
