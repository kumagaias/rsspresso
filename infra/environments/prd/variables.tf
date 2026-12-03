variable "aws_region" {
  description = "AWS region"
  type        = string
  default     = "ap-northeast-1"
}
variable "alert_email" {
  description = "Email address for budget alerts"
  type        = string
}
variable "lambda_image_tag" {
  description = "An ECR tag to resolve to an immutable digest. Leave empty to keep the ZIP Lambdas active while bootstrapping ECR."
  type        = string
  default     = "release-20261202-otp"

  validation {
    condition     = var.lambda_image_tag == "" || can(regex("^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$", var.lambda_image_tag))
    error_message = "lambda_image_tag must be empty or a valid ECR image tag."
  }
}

variable "cognito_login_enabled" {
  description = "Enable account login after the email-only Cognito configuration is ready."
  type        = bool
  default     = false
}

variable "cognito_resources_enabled" {
  description = "Provision the confidential Cognito client before switching production traffic."
  type        = bool
  default     = false
}

variable "magic_login_resources_enabled" {
  description = "Prepare the custom login trigger before enabling it in the user pool."
  type        = bool
  default     = false
}

variable "magic_login_enabled" {
  description = "Enable code-or-link custom authentication after validating its infrastructure."
  type        = bool
  default     = false
}

variable "magic_login_triggers_enabled" {
  description = "Attach custom auth triggers for direct staging checks before exposing the feature."
  type        = bool
  default     = false
}

variable "lambda_image_retention_count" {
  description = "Number of recent Lambda images retained, temporarily adjustable for safe rollout."
  type        = number
  default     = 3
  validation {
    condition     = var.lambda_image_retention_count >= 3 && floor(var.lambda_image_retention_count) == var.lambda_image_retention_count
    error_message = "Retain at least three Lambda images."
  }
}
