output "lambda_function_url" {
  description = "Lambda Function URL"
  value       = local.api_function_url
}

output "lambda_ecr_repository_url" {
  description = "ECR repository for the shared API and scheduler image"
  value       = aws_ecr_repository.lambda.repository_url
}

output "lambda_image_digest" {
  description = "Resolved immutable ECR digest, when container Lambdas are active"
  value       = var.lambda_image_tag == "" ? null : data.aws_ecr_image.lambda[0].image_digest
}

output "cognito_user_pool_id" {
  description = "Cognito user pool ID for the web account login"
  value       = aws_cognito_user_pool.rsspresso.id
}

output "cognito_domain" {
  description = "Managed Cognito domain used for email sign-in"
  value       = var.cognito_login_enabled ? "https://${aws_cognito_user_pool_domain.rsspresso[0].domain}.auth.${var.aws_region}.amazoncognito.com" : null
}

output "cognito_app_client_id" {
  description = "Public OAuth client ID for email sign-in"
  value       = var.cognito_login_enabled ? aws_cognito_user_pool_client.web[0].id : null
}

output "cloudfront_domain" {
  description = "CloudFront Distribution Domain"
  value       = aws_cloudfront_distribution.main.domain_name
}

output "cloudfront_distribution_id" {
  description = "CloudFront Distribution ID"
  value       = aws_cloudfront_distribution.main.id
}

output "s3_bucket" {
  description = "S3 Bucket for Static Website"
  value       = aws_s3_bucket.web.bucket
}

output "dynamodb_table" {
  description = "DynamoDB Table Name"
  value       = aws_dynamodb_table.main.name
}

output "acm_certificate_validation" {
  description = "ACM Certificate DNS Validation Records (add these to kumagaias-com-infra)"
  value = {
    for dvo in aws_acm_certificate.main.domain_validation_options : dvo.domain_name => {
      name   = dvo.resource_record_name
      type   = dvo.resource_record_type
      value  = dvo.resource_record_value
    }
  }
}

output "custom_domains" {
  description = "Custom Domains"
  value = {
    web = aws_route53_record.web.name
    api = aws_route53_record.api.name
  }
}
