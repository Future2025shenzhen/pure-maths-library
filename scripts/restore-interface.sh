#!/usr/bin/env bash
# Restore the immutable, already published release. No database credentials.
set -euo pipefail
target="$RUNNER_TEMP/verified"
mkdir "$target"
gh api "repos/$GITHUB_REPOSITORY/actions/artifacts/17767451107/zip" > "$RUNNER_TEMP/verified.zip"
echo "0cd3dd7dd32a18868204c9c4edc1ca5ebaf0ed0a973022cd5ca2e108f88c9d0c  $RUNNER_TEMP/verified.zip" | sha256sum -c -
unzip -p "$RUNNER_TEMP/verified.zip" inventory.sha256 > "$RUNNER_TEMP/inventory.sha256"
unzip -p "$RUNNER_TEMP/verified.zip" artifact.tar | tar -xf - -C "$target"
(
  cd "$target"
  wc -l "$RUNNER_TEMP/inventory.sha256"
  sha256sum -c --quiet "$RUNNER_TEMP/inventory.sha256"
)
if [[ "${1:-upgrade}" == rollback ]]; then
  # Deliver a retiring worker at the previous URL for already installed users.
  cp scripts/retire-worker.js "$target/sw.js"
else
  node scripts/prepare-interface.mjs "$target"
  (
    cd "$target"
    grep -E '  \./(assets/|data/|vendor/|account-config\.json)' "$RUNNER_TEMP/inventory.sha256" > "$RUNNER_TEMP/protected.sha256"
    grep -q '  ./assets/p3.pdf$' "$RUNNER_TEMP/protected.sha256"
    grep -q '  ./data/review-pages.json$' "$RUNNER_TEMP/protected.sha256"
    grep -q '  ./account-config.json$' "$RUNNER_TEMP/protected.sha256"
    sha256sum -c --quiet "$RUNNER_TEMP/protected.sha256"
    wc -l "$RUNNER_TEMP/protected.sha256"
  )
fi
mv dist "$RUNNER_TEMP/current-source"
mv "$target" dist
