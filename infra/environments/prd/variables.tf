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
  default     = ""

  validation {
    condition     = var.lambda_image_tag == "" || can(regex("^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$", var.lambda_image_tag))
    error_message = "lambda_image_tag must be empty or a valid ECR image tag."
  }
}

variable "cognito_google_login_enabled" {
  description = "Create the public Cognito app client after the Google IdP has been configured outside Terraform."
  type        = bool
  default     = false
}
