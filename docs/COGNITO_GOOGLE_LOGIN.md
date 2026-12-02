# Google Sign-In Setup

The account page uses Cognito Hosted UI with Google as its only identity provider. The web client is a public OAuth client using Authorization Code with PKCE. The browser keeps short-lived Cognito tokens in `sessionStorage`; the API independently verifies Cognito access tokens before issuing or rotating an MCP API token.

The Google OAuth client secret is entered in the Cognito console and stays out of Terraform state and GitHub. No GitHub Actions workflow or AWS deployment is included in this setup.

## 1. Create the Cognito Pool and Domain

Use the existing production Terraform state and deployment process described in [DEPLOYMENT.md](DEPLOYMENT.md). The first reviewed apply creates the user pool and managed domain while `cognito_google_login_enabled` remains `false`.

Read the outputs:

```bash
cd infra/environments/prd
terraform output -raw cognito_user_pool_id
terraform output -raw cognito_domain
```

Wait until the managed Cognito domain is active before configuring Google.

## 2. Create a Google OAuth Client

In Google Cloud Console, create an OAuth client with application type **Web application**. Add this exact authorized redirect URI, using the Cognito domain output:

```text
<cognito_domain>/oauth2/idpresponse
```

For example, if `cognito_domain` is `https://rsspresso-prd-843925270284.auth.ap-northeast-1.amazoncognito.com`, the redirect URI is:

```text
https://rsspresso-prd-843925270284.auth.ap-northeast-1.amazoncognito.com/oauth2/idpresponse
```

## 3. Configure Google in Cognito

In the Cognito user pool console, add **Google** under the identity providers and provide the Google OAuth client ID and client secret. Request the `openid`, `email`, and `profile` scopes, and map the Google `email` attribute to the Cognito `email` attribute. Save the provider before enabling the Cognito app client.

Do not put the Google secret in `terraform.tfvars`, source files, command history, or GitHub Secrets for this manual setup. Cognito stores the provider secret.

## 4. Enable the Public Web Client

In the ignored local `infra/environments/prd/terraform.tfvars`, set:

```hcl
cognito_google_login_enabled = true
```

Review the Terraform plan, then apply it through the production deployment process. This creates a public OAuth client limited to Google, Authorization Code grant, and the `openid email profile` scopes. Its callback is `https://rsspresso.kumagaias.com/account.html`; its sign-out URL is `https://rsspresso.kumagaias.com/`.

The API Lambda receives the user pool ID, client ID, and hosted domain as runtime configuration. The account page reads the public client configuration from `GET /v1/auth/config`; no OAuth secret is returned to the browser.

CloudFront has a dedicated `/v1/keys` behavior with caching disabled and the `Authorization` header forwarded, so one user's token status cannot be cached or shared with another request.

## Token Behavior

- `GET /v1/keys` requires a valid Cognito access token and reports only whether the account has a token and when it was issued.
- `POST /v1/keys` requires a valid Cognito access token, is limited by IP and Cognito account, and issues a new token.
- Only one token is active per Cognito account. Rotation invalidates the previous token.
- The MCP token is a bearer credential: anyone who has it can make requests as that account. It does not expire automatically, so keep it private and rotate it if it may have been exposed.
- The raw MCP token is returned once and is not stored. The account page keeps the revealed token only in page memory and will not recover it after navigation or reload.
- The API stores a bcrypt hash and a SHA-256 digest as a high-entropy lookup key; authentication checks the digest mapping against the account's current key. Cognito access tokens and MCP API tokens are separate credentials.
- Previously issued anonymous tokens stop working after deployment. Sign in and issue a new token for each account.

If sign-in is not configured in production, check that the Google provider exists in Cognito and `cognito_google_login_enabled` has been applied. Do not run Terraform from a fresh clone without the production state.
