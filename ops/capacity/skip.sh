#!/bin/sh
# Vercel skips a build on zero. Continue on missing history or unknown paths.
set -u
[ "${VERCEL_GIT_COMMIT_REF:-}" = "garry/consolidate-styles" ] && exit 0
base=${VERCEL_GIT_PREVIOUS_SHA:-}
case "$base" in ''|*[!0-9a-f]*) exit 1;; esac
[ "${#base}" -eq 40 ] || exit 1
git merge-base --is-ancestor "$base" HEAD || exit 1
changed=$(git diff --no-renames --name-only "$base" HEAD --) || exit 1
[ -n "$changed" ] || exit 1
printf '%s\n' "$changed" | grep -Ev '^(docs/|ops/|README\.md$|CONTRIBUTING\.md$|AGENTS\.md$)' >/dev/null
[ "$?" -eq 1 ] || exit 1
exit 0
