output "lambda_function_url" {
  description = "Lambda Function URL"
  value       = aws_lambda_function_url.api.function_url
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
