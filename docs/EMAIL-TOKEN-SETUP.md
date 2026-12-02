# Email verification and MCP tokens

The token form is disabled unless `email_token_enabled` is explicitly set to true. Terraform requires the dedicated SES identity to be verified before it grants the Lambda role permission to send from `noreply@rsspresso.kumagaias.com`. SES is in production sending mode, but the domain DKIM verification is pending. Public DNS is owned by the shared `kumagaias-com-infra` repository; its repository instructions require review and a separate instruction before adding the following records.

| Type | Name | Value |
|---|---|---|
| CNAME | `5l24giogrbdk54doo7q45f2jmgsdybst._domainkey.rsspresso.kumagaias.com` | `5l24giogrbdk54doo7q45f2jmgsdybst.dkim.amazonses.com` |
| CNAME | `hpiygnm25o5f72h6j7eoqbpamx4n72xi._domainkey.rsspresso.kumagaias.com` | `hpiygnm25o5f72h6j7eoqbpamx4n72xi.dkim.amazonses.com` |
| CNAME | `t4bwvjw6a46z2htfcmv744ydkk5g52hi._domainkey.rsspresso.kumagaias.com` | `t4bwvjw6a46z2htfcmv744ydkk5g52hi.dkim.amazonses.com` |

The service sends an eight-digit verification code with a ten-minute expiry. Only after the recipient enters the code can the service report an existing token or issue one. A token is shown once in the browser; it is not sent in email or saved in browser storage. Explicit replacement revokes the previous token and invalidates earlier verification codes for that address. A lost response can be recovered by requesting another code and choosing replacement. The backend stores hashes rather than plaintext codes, tokens or email addresses.

Code requests and verification are bounded by IP, address and global hourly limits. Personal Gmail addresses are canonicalized for identity and abuse controls according to Google's [dot](https://support.google.com/mail/answer/7436150) and [plus-alias](https://support.google.com/mail/answer/22370) rules; other email providers' local parts remain case-sensitive for identity because they can represent distinct mailboxes. Rate limiting lowercases those addresses separately. The service does not attempt to merge all possible provider-specific aliases.

Before activation, confirm that SES reports the dedicated identity verified, review the Terraform plan and publish the tested image and UI. Verify delivery to a user-authorized test address, first issue, duplicate notification after verification, explicit rotation, old-token rejection and recovery after a lost response. Do not log the verification code or bearer token.
