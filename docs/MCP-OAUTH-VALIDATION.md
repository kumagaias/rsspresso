# MCP OAuth release checks

The Cognito resources and API authentication switch are disabled by default. Keep them disabled in production until the checks below pass in an isolated user pool and the planned production changes have been reviewed. The existing account login and API keys must continue to work.

## Client discovery and scopes

- Verify that the protected-resource metadata identifies the exact `/mcp` resource, the Cognito issuer, and the custom `/access` scope. Confirm the client's authorization request carries that resource and scope; the access token must contain both the matching `aud` and scope.
- Kiro's documented default scope set does not include the RSSPresso scope and includes `offline_access`, which Cognito does not accept as a custom scope. Configure the top-level `oauthScopes` array with the exact custom scope in the Kiro MCP server entry. Remove any static `Authorization` header when testing OAuth. Check the actual authorization request and the installed Kiro version.
- Verify Claude Code and Codex select their own metadata documents and request the custom scope. When a client does not request a scope, verify Cognito grants the configured custom scope; do not assume this behavior for every client version. Do not configure a static bearer header when testing OAuth.
- Test both Codex callback modes supported by the client: its stable metadata document and its callback-specific metadata URL. The wildcard in the Cognito policy is restricted to the OpenAI-controlled Codex metadata path, but exact redirect validation and issuer-mix-up defenses still require end-to-end verification.
- Cognito must be able to fetch each metadata document from its own network. A browser or local fetch is insufficient evidence. In particular, verify the Claude Code document is fetched successfully; access restrictions have been reported for cloud egress addresses.

## Sign-in and isolation

- Verify new-user and existing-user email OTP sign-in in the isolated pool, consent, PKCE S256, automatic return to each client, tool listing, refresh, and reconnect. Managed login sends Cognito's own OTP email; it does not reuse the existing custom magic-link email flow.
- Verify the same Cognito subject sees the same subscriptions through OAuth and an API key. A second user must not see or modify the first user's subscriptions or preferences.
- Reject invalid signatures, unknown issuers, wrong or missing audience, wrong scope, ID tokens, expired tokens, and replayed authorization codes. Test mismatched state, PKCE verifier, redirect URI, and resource.
- Check behavior when Cognito or metadata discovery is unavailable; no request may be accepted without valid credentials. Check rate limits, sensitive-data logging, and authorization header handling.
- Check legacy API-key initialization and tool calls before and after the switch. Test rollback of the runtime switch without deleting existing clients, subscriptions, or account data.

## Release

Review the Terraform plan, IAM, resource lifecycle and Cognito configuration. Run the full tests, type checking, lint and the required container security scan. Record actual client versions and evidence, then stage resources before enabling the API and discovery behavior. Do not present any of the unverified flows as available.
