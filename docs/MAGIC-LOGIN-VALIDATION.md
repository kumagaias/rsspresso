# Code and link sign-in validation

The custom Cognito login flow is disabled until a live isolated test and a security review pass. It is not a replacement for the existing production email OTP flow yet.

## Test environment

Use a separate Cognito user pool and table, a test-only confidential app client, the current scanned Lambda image, and the verified SES sender. Do not connect the test trigger to the production user pool. Verify that the trigger role can access only test challenge keys, the test user pool client and the permitted SES identity. Keep test credentials and delivered proofs out of logs and history.

Use the recipient previously authorized by the user for delivery testing. Create a confirmed test user in the test pool and verify the sender's SES status and any sandbox recipient restrictions before sending. Confirm that the Lambda image includes `dist/login-trigger.handler` and that the test app client allows `CUSTOM_AUTH`.

## Required behavior

- Initiate a sign-in for the test user and verify that the same email contains an eight-digit code and a login link, with a ten-minute lifetime.
- Enter the code in the initiating browser and confirm that Cognito issues an access token and the user's account page loads. A later use of the link must fail.
- Start a fresh request and open the link in a separate browser session or device. Confirm the account page loads without entering the code and that subsequent use of either proof fails.
- Enter an incorrect code before the correct code and before the link in separate requests. Verify the correct proof remains usable within the attempt limit and that repeated incorrect attempts are rejected.
- Check expiry, simultaneous code/link redemption, repeated resend, disabled feature behavior, unknown users, SES failures, Cognito timeouts, rate limits, and removal of the encrypted session and hashes on successful consumption.
- Confirm the URL fragment is removed from the browser address bar before API calls; the proof must not appear in application, proxy, Lambda or browser-history logs. Examine whether the recipient's email-security link scanner executes JavaScript and consumes links before the user opens them.
- Check both English and Japanese copy, small-screen layout, keyboard operation, and a user with an existing API token. Verify that successful login grants access only to that user's token and subscriptions.

## Release gate

Run the full backend suite, type check, lint, infrastructure validation, container vulnerability scan, and code/security review against the exact candidate. Verify the active API and scheduler image digests will stay within ECR's three-image retention window. Review a fresh Terraform plan, provision the trigger before enabling it, and retain a tested rollback to existing email OTP. Verify a real delivery and both login paths after activation. Do not claim the feature is live until these checks pass.
