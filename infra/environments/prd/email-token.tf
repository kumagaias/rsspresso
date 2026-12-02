variable "email_token_enabled" {
  description = "Enable email token delivery only after the SES domain is verified."
  type        = bool
  default     = false
}

resource "aws_iam_role_policy" "email_token_sending" {
  count = var.email_token_enabled ? 1 : 0
  name  = "rsspresso-token-email"
  role  = aws_iam_role.lambda_exec.id
  lifecycle {
    precondition {
      condition     = aws_sesv2_email_identity.rsspresso.verified_for_sending_status
      error_message = "Verify the rsspresso SES sending domain before enabling token email."
    }
  }
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Action    = ["ses:SendEmail"]
      Resource  = aws_sesv2_email_identity.rsspresso.arn
      Condition = { StringEquals = { "ses:FromAddress" = "noreply@rsspresso.kumagaias.com" } }
    }]
  })
}
