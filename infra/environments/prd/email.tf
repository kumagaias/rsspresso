resource "aws_sesv2_email_identity" "rsspresso" {
  email_identity = "rsspresso.kumagaias.com"
}

output "email_dkim_tokens" {
  description = "SES Easy DKIM tokens for the shared DNS configuration."
  value       = aws_sesv2_email_identity.rsspresso.dkim_signing_attributes[0].tokens
}
