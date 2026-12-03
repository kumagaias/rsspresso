resource "aws_cognito_user_pool" "rsspresso" {
  name                     = "rsspresso-prd"
  username_attributes      = ["email"]
  auto_verified_attributes = ["email"]
  deletion_protection      = "ACTIVE"
  user_pool_tier           = "ESSENTIALS"

  # Cognito currently requires PASSWORD here. The confidential client is only
  # reachable through the server broker, which accepts email OTP challenges.
  sign_in_policy {
    allowed_first_auth_factors = ["EMAIL_OTP", "PASSWORD"]
  }

  email_configuration {
    email_sending_account = "DEVELOPER"
    from_email_address    = "rsspresso <noreply@rsspresso.kumagaias.com>"
    source_arn            = "arn:aws:ses:${var.aws_region}:${data.aws_caller_identity.current.account_id}:identity/rsspresso.kumagaias.com"
  }

  dynamic "lambda_config" {
    for_each = var.magic_login_enabled || var.magic_login_triggers_enabled ? [1] : []
    content {
      define_auth_challenge          = aws_lambda_function.login_challenge[0].arn
      create_auth_challenge          = aws_lambda_function.login_challenge[0].arn
      verify_auth_challenge_response = aws_lambda_function.login_challenge[0].arn
    }
  }

  lifecycle {
    precondition {
      condition     = !(var.magic_login_enabled || var.magic_login_triggers_enabled) || (var.magic_login_resources_enabled && var.cognito_login_enabled && var.lambda_image_tag != "")
      error_message = "Prepare the custom login Lambda and enable Cognito before enabling magic login."
    }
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

# The stack exports only the client ID. Its secret stays in Cognito.
resource "aws_cloudformation_stack" "cognito_client" {
  count = var.cognito_resources_enabled || var.cognito_login_enabled ? 1 : 0
  name  = "rsspresso-cognito-client-prd"
  lifecycle {
    prevent_destroy = true
    precondition {
      condition     = !var.cognito_login_enabled || !var.email_token_enabled
      error_message = "Disable legacy email-token issuance when enabling Cognito sign-in."
    }
  }
  policy_body = jsonencode({
    Statement = [
      { Effect = "Allow", Action = "Update:*", Principal = "*", Resource = "*" },
      { Effect = "Deny", Action = ["Update:Replace", "Update:Delete"], Principal = "*", Resource = "LogicalResourceId/Client" }
    ]
  })
  template_body = jsonencode({
    AWSTemplateFormatVersion = "2010-09-09"
    Resources = {
      Client = {
        Type                = "AWS::Cognito::UserPoolClient"
        DeletionPolicy      = "Retain"
        UpdateReplacePolicy = "Retain"
        Properties = {
          UserPoolId                 = aws_cognito_user_pool.rsspresso.id
          ClientName                 = "rsspresso-private-prd"
          GenerateSecret             = true
          ExplicitAuthFlows          = concat(["ALLOW_USER_AUTH", "ALLOW_REFRESH_TOKEN_AUTH"], var.magic_login_resources_enabled ? ["ALLOW_CUSTOM_AUTH"] : [])
          PreventUserExistenceErrors = "ENABLED"
          EnableTokenRevocation      = true
          AuthSessionValidity        = 15
          AccessTokenValidity        = 1
          IdTokenValidity            = 1
          RefreshTokenValidity       = 30
          TokenValidityUnits         = { AccessToken = "hours", IdToken = "hours", RefreshToken = "days" }
        }
      }
    }
    Outputs = { ClientId = { Value = { Ref = "Client" } } }
  })
}

resource "aws_iam_role_policy" "cognito_broker" {
  count = var.cognito_resources_enabled || var.cognito_login_enabled ? 1 : 0
  name  = "rsspresso-cognito-client-read"
  role  = aws_iam_role.lambda_exec.id
  policy = jsonencode({
    Version   = "2012-10-17"
    Statement = [{ Effect = "Allow", Action = ["cognito-idp:DescribeUserPoolClient"], Resource = aws_cognito_user_pool.rsspresso.arn }]
  })
}
