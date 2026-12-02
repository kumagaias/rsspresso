resource "aws_cognito_user_pool" "rsspresso" {
  name                     = "rsspresso-prd"
  username_attributes      = ["email"]
  auto_verified_attributes = ["email"]
  deletion_protection      = "ACTIVE"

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
  domain       = "rsspresso-prd-843925270284"
  user_pool_id = aws_cognito_user_pool.rsspresso.id
}

# Add the Google provider in Cognito Console first. Keeping its client secret
# outside Terraform avoids putting the Google secret in Terraform state.
resource "aws_cognito_user_pool_client" "web" {
  count        = var.cognito_google_login_enabled ? 1 : 0
  name         = "rsspresso-web-prd"
  user_pool_id = aws_cognito_user_pool.rsspresso.id

  generate_secret                      = false
  supported_identity_providers         = ["Google"]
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
