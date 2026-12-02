resource "aws_cognito_user_pool" "rsspresso" {
  name                     = "rsspresso-prd"
  username_attributes      = ["email"]
  auto_verified_attributes = ["email"]
  deletion_protection      = "ACTIVE"
  user_pool_tier           = "ESSENTIALS"

  # AWS currently rejects EMAIL_OTP alone. Login remains disabled until this
  # can be changed to the requested email-only policy.
  sign_in_policy {
    allowed_first_auth_factors = ["EMAIL_OTP", "PASSWORD"]
  }

  email_configuration {
    email_sending_account  = "DEVELOPER"
    from_email_address     = "rsspresso <noreply@kumagaias.com>"
    source_arn             = "arn:aws:ses:${var.aws_region}:${data.aws_caller_identity.current.account_id}:identity/kumagaias.com"
  }

  username_configuration {
    case_sensitive = false
  }

  tags = {
    Name        = "rsspresso-prd"
    Environment = "prd"
    Project     = "rsspresso"
  }
}

resource "aws_cognito_user_pool_domain" "rsspresso" {
  count        = var.cognito_login_enabled ? 1 : 0
  domain       = "rsspresso-prd-843925270284"
  user_pool_id = aws_cognito_user_pool.rsspresso.id
  managed_login_version = 2
}

resource "aws_cognito_user_pool_client" "web" {
  count        = var.cognito_login_enabled ? 1 : 0
  lifecycle {
    precondition {
      condition     = !contains(aws_cognito_user_pool.rsspresso.sign_in_policy[0].allowed_first_auth_factors, "PASSWORD")
      error_message = "Configure and verify email-only Cognito authentication before enabling login."
    }
  }
  name         = "rsspresso-web-prd"
  user_pool_id = aws_cognito_user_pool.rsspresso.id

  generate_secret                      = false
  supported_identity_providers         = ["COGNITO"]
  explicit_auth_flows                  = ["ALLOW_USER_AUTH", "ALLOW_REFRESH_TOKEN_AUTH"]
  allowed_oauth_flows_user_pool_client = true
  allowed_oauth_flows                  = ["code"]
  allowed_oauth_scopes                 = ["openid", "email", "profile"]
  callback_urls                       = ["https://rsspresso.kumagaias.com/account.html"]
  logout_urls                         = ["https://rsspresso.kumagaias.com/"]

  access_token_validity  = 1
  id_token_validity      = 1
  refresh_token_validity = 30
  token_validity_units {
    access_token  = "hours"
    id_token      = "hours"
    refresh_token = "days"
  }

  enable_token_revocation        = true
  prevent_user_existence_errors  = "ENABLED"

}
