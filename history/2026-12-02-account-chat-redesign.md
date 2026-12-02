# Account authentication and site redesign

## Goal

Add Google-only Cognito login and controlled MCP token issuance, match chat replies to English/Japanese input, and refresh the public site with a restrained Hallmark-guided editorial design.

## Progress and decisions

- Added Cognito Hosted UI configuration for an Authorization Code + PKCE public client. Google IdP setup remains manual so its secret stays outside Terraform state.
- `/v1/keys` now requires a verified Cognito access token. Each account has one active token; rotation invalidates the prior token, stores only hashes, and returns plaintext once. IP and account issuance limits are applied.
- Added `/account.html` for Google sign-in, issue/rotation, one-time reveal, and Kiro configuration copy. Cognito session tokens stay in `sessionStorage`; the MCP token is not persisted by the page.
- Added a dedicated CloudFront `/v1/keys` behavior with authorization forwarding and caching disabled.
- Chat sends the detected Japanese/English language to the backend; the assistant and its UI feedback use that language.
- Applied Hallmark's editorial direction, responsive/accessibility gates, and a generated 303 KB reading-desk still. Added the requested brief Hallmark guidance to global `AGENTS.md`.
- Updated deployment, Google setup, chat, requirements, and README documentation. GitHub Actions remains a future phase; Lambda image activation remains manual.
- Legacy anonymous tokens are rejected after rollout; users must sign in and issue a new token. This also removes the expensive unauthenticated scan of bcrypt hashes.
- Aggregate hourly limits bound chat, feed submissions and MCP even when a direct-origin caller forges a viewer IP header. Publisher suggestions were expanded to four, and every discovered feed is still validated.
- MCP daily discovery/submission quotas now use atomic fixed-window counters. Feed health resolves registered URLs correctly, recovered URLs are indexed transactionally, and scheduled fetching includes revived feeds.
- The catalog accepts free-form topics and reads canonical metadata to respect current status and report flags. Reports are keyed per user. Removed unsupported feed-generation claims from the site and README and updated the privacy description for sign-in and rate limiting.
- Prepared immutable ECR tags after a High/Critical infrastructure scan. WAF and customer-managed KMS were removed at the user's explicit request; the scan's WAF and customer-managed KMS findings remain release blockers under the global security gate.
- Production npm dependency audit reported no known vulnerabilities. Deployment is pending the unresolved security gate and Google OAuth configuration: deploying the new API before Google sign-in is configured would prevent legacy token users from issuing replacements.
- Read-only checks found no existing rsspresso Cognito user pool in ap-northeast-1 and no 1Password item title matching rsspresso. No credential values were read.

## Checks and limits

- Follow-up work aligned scheduled item storage with digest fields, added atomic catalog registration, hardened URL fetching against DNS rebinding, and guarded concurrent token rotation.
- Backend type checking and API/scheduler bundles succeeded. The local unit suite has 50 passing tests covering parsing, discovery, registration, chat, HTTP boundaries, rate limits, key rotation, feed health, outbound URL protections and digest read tracking. Terraform validation passed after removing an unsupported Cognito client argument.
- Digest read tracking now records individual displayed articles and paginates past read items; legacy read positions remain supported.
- Host DNS resolution failed, but the production Lambda image built successfully and its container fetched and validated the public HN RSS feed (20 articles, one validated candidate). Local Chrome screenshot generation failed; the user viewed the static preview.
- Hallmark static lint passed with zero findings. Render tier was not run.
- Confirmed the Docker image's default command serves the API handler and Terraform overrides the scheduler image command to its scheduler handler.
- A read-only Terraform plan was reviewed by resource address; no Terraform apply, AWS deployment, or commits were performed. The user opened the local static preview; its chat cannot work without an API. Terraform state/tfvars contents were not inspected.

## Next steps

- Configure the Google identity provider in Cognito, enable the public app client through the trusted production Terraform state, then deploy the frontend and API changes manually.
- Notify existing anonymous token users that they must sign in and issue a new token.
- Consider GitHub Actions after the Terraform state has a reviewed remote-state migration.
