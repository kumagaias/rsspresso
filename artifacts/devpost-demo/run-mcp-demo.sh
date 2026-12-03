#!/bin/zsh
set -euo pipefail

if [[ -z "${RSSPRESSO_API_TOKEN:-}" ]]; then
  print -u2 "RSSPRESSO_API_TOKEN is not set. Set it through a hidden prompt first."
  exit 1
fi

exec codex exec \
  --ephemeral \
  --sandbox read-only \
  --ask-for-approval never \
  -c 'mcp_servers.rsspresso.url="https://api.rsspresso.kumagaias.com/mcp"' \
  -c 'mcp_servers.rsspresso.bearer_token_env_var="RSSPRESSO_API_TOKEN"' \
  "Use only the rsspresso MCP search_catalog tool. Search topic news, language en, limit 3. Do not call any other tool. Print the returned feed titles and URLs and the total count."
