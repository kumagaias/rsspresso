# Email code sign-in

The account page redirects to Cognito managed login. The user registers or signs in with an email address and a one-time code. The public client uses Authorization Code with PKCE; the API verifies Cognito access tokens before issuing or rotating an MCP token.

The user pool uses Cognito Essentials, permits `EMAIL_OTP` as the first factor, and sends mail through SES from `noreply@kumagaias.com`. The `kumagaias.com` SES identity must be verified and SES production sending enabled in the deployment region. Check SES quotas and Cognito pricing before rollout.

After the first reviewed Terraform apply, a programmatically created app client needs a managed login style. Create one using Cognito's default values in the Cognito console, or run the following with the trusted deployment profile:

```bash
aws cognito-idp create-managed-login-branding \
  --region ap-northeast-1 \
  --user-pool-id "$(terraform output -raw cognito_user_pool_id)" \
  --client-id "$(terraform output -raw cognito_app_client_id)" \
  --use-cognito-provided-values
```

The command is needed only if no style is assigned to this client. Confirm the SES identity and managed login style before directing users to `/account.html`.

Each account has one active MCP bearer token. Issuance shows the token once and stores only hashes; rotation invalidates the prior token. Users must save the token securely. Anonymous tokens issued by the older endpoint stop working after the API is deployed, so communicate the migration before rollout.
