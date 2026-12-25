#!/bin/bash

set -e

# Cheap and dependency-free, so it runs before the install and reports a missing
# changelog registration in seconds rather than after a full build.
"$(dirname "$0")/check-changelog-registration.sh"

cd src

npm ci

npm run lint
npm exec -- prettier --check .
npm test
# Field Notes share cards are committed build output. Re-render them in memory
# and fail if any is missing, orphaned, over the size cap, or stale against its
# note's title/description/category/artwork. Needs no build.
npm run og:check
npm run build
# Diagrams render in the reader's browser, so `npm run build` above passes even
# with a malformed one - check them here rather than finding out after deploy.
# After the build, because the build's own sync-references populates the
# generated reference pages this needs to scan; running it first meant either
# skipping those pages or cloning avocado-linux/references twice.
npm run check-mermaid
