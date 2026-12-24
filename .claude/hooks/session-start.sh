#!/bin/bash
# Gets a Claude Code cloud session ready to build and check the demo. On anybody's own computer it does nothing.
set -euo pipefail
[ "${CLAUDE_CODE_REMOTE:-}" = true ] || exit 0
cd "${CLAUDE_PROJECT_DIR:-$(dirname "$0")/../..}"

# a setting for every later command, written once however often the session starts
keep() {
  [ -n "${CLAUDE_ENV_FILE:-}" ] || return 0
  grep -qxF "$1" "$CLAUDE_ENV_FILE" 2>/dev/null || echo "$1" >>"$CLAUDE_ENV_FILE"
}

# the demo is checked on Node 24, and the container's own is older
if [ -x /opt/node24/bin/node ]; then
  export PATH="/opt/node24/bin:$PATH"
  # shellcheck disable=SC2016 # $PATH is for the later commands to fill in
  keep 'export PATH="/opt/node24/bin:$PATH"'
fi

# the container has a Chromium, but not the build that playwright-core looks for
if [ -x /opt/pw-browsers/chromium ]; then
  keep 'export CHROME=/opt/pw-browsers/chromium'
fi

# the packages, only if something that decides about them has changed since they were last installed
stamp=demo/node_modules/.session-start.sha256
if ! sha256sum --check --status "$stamp" 2>/dev/null; then
  rm -f "$stamp"
  (cd demo && npm ci --no-audit --no-fund) >&2
  sha256sum .claude/hooks/session-start.sh demo/package.json demo/package-lock.json >"$stamp"
fi
