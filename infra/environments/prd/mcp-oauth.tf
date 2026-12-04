# Staged separately from the current account client and disabled by default.
# Do not enable traffic until all intended MCP clients and the real email OTP
# flow have been verified against these resources.
variable "mcp_oauth_resources_enabled" {
  description = "Prepare Cognito resources for MCP OAuth without enabling API authentication."
  type        = bool
  default     = false
}

variable "mcp_oauth_domain_prefix" {
  description = "Globally unique Cognito managed-login domain prefix for staged MCP OAuth."
  type        = string
  default     = ""
}

variable "mcp_oauth_enabled" {
  description = "Enable the verified MCP OAuth flow on the API and expose its discovery document."
  type        = bool
  default     = false
  validation {
    condition     = !var.mcp_oauth_enabled || (var.mcp_oauth_resources_enabled && var.cognito_login_enabled && var.lambda_image_tag != "")
    error_message = "Prepare MCP OAuth and Cognito resources and use a tested container image before enabling MCP OAuth."
  }
}

locals {
  mcp_oauth_resource = "https://api.rsspresso.kumagaias.com/mcp"
  mcp_oauth_scope    = "${local.mcp_oauth_resource}/access"
}

resource "aws_cognito_resource_server" "mcp" {
  count        = var.mcp_oauth_resources_enabled ? 1 : 0
  identifier   = local.mcp_oauth_resource
  name         = "rsspresso-mcp"
  user_pool_id = aws_cognito_user_pool.rsspresso.id
  scope {
    scope_name        = "access"
    scope_description = "Use RSSPresso MCP tools"
  }
}

resource "aws_cognito_user_pool_client" "mcp" {
  count                                = var.mcp_oauth_resources_enabled ? 1 : 0
  name                                 = "rsspresso-mcp-oauth-prd"
  user_pool_id                         = aws_cognito_user_pool.rsspresso.id
  generate_secret                      = false
  allowed_oauth_flows_user_pool_client = true
  allowed_oauth_flows                  = ["code"]
  allowed_oauth_scopes                 = [aws_cognito_resource_server.mcp[0].scope_identifiers[0]]
  callback_urls                        = ["http://127.0.0.1/oauth/callback"]
  supported_identity_providers         = ["COGNITO"]
  explicit_auth_flows                  = ["ALLOW_USER_AUTH", "ALLOW_REFRESH_TOKEN_AUTH"]
  prevent_user_existence_errors        = "ENABLED"
  enable_token_revocation              = true
}

resource "aws_cognito_user_pool_domain" "mcp" {
  count                 = var.mcp_oauth_resources_enabled ? 1 : 0
  domain                = var.mcp_oauth_domain_prefix
  user_pool_id          = aws_cognito_user_pool.rsspresso.id
  managed_login_version = 2
  lifecycle {
    precondition {
      condition     = can(regex("^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$", var.mcp_oauth_domain_prefix))
      error_message = "Set an available Cognito domain prefix before staging MCP OAuth."
    }
  }
}

resource "aws_cloudformation_stack" "mcp_oauth" {
  count = var.mcp_oauth_resources_enabled ? 1 : 0
  name  = "rsspresso-mcp-oauth-prd"
  template_body = jsonencode({
    AWSTemplateFormatVersion = "2010-09-09"
    Resources = {
      Branding = {
        Type = "AWS::Cognito::ManagedLoginBranding"
        Properties = {
          ClientId                 = aws_cognito_user_pool_client.mcp[0].id
          UserPoolId               = aws_cognito_user_pool.rsspresso.id
          UseCognitoProvidedValues = true
        }
      }
      ClientMetadata = {
        Type = "AWS::Cognito::CIMDPolicy"
        Properties = {
          ClientId   = aws_cognito_user_pool_client.mcp[0].id
          UserPoolId = aws_cognito_user_pool.rsspresso.id
          PolicyName = "rsspresso-mcp-clients"
          URLPatterns = [
            "https://kiro.dev/oauth/client-metadata.json",
            "https://claude.ai/oauth/claude-code-client-metadata",
            "https://chatgpt.com/oauth/codex/client.json",
            "https://chatgpt.com/oauth/codex/*/client.json",
          ]
        }
      }
    }
  })
  depends_on = [aws_cognito_user_pool_domain.mcp]
}
