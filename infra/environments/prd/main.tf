terraform {
  required_version = ">= 1.0"
  
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

provider "aws" {
  region = var.aws_region
}

provider "aws" {
  alias  = "us_east_1"
  region = "us-east-1"
}

# DynamoDB Table
resource "aws_dynamodb_table" "main" {
  name           = "rsspresso-prd"
  billing_mode   = "PAY_PER_REQUEST"
  hash_key       = "PK"
  range_key      = "SK"

  attribute {
    name = "PK"
    type = "S"
  }

  attribute {
    name = "SK"
    type = "S"
  }

  attribute {
    name = "TopicPK"
    type = "S"
  }

  attribute {
    name = "HealthSK"
    type = "S"
  }

  attribute {
    name = "StatusPK"
    type = "S"
  }

  attribute {
    name = "TimeSK"
    type = "S"
  }

  global_secondary_index {
    name            = "GSI2-TopicIndex"
    hash_key        = "TopicPK"
    range_key       = "HealthSK"
    projection_type = "ALL"
  }

  global_secondary_index {
    name            = "GSI3-StatusIndex"
    hash_key        = "StatusPK"
    range_key       = "TimeSK"
    projection_type = "ALL"
  }

  ttl {
    attribute_name = "ttl"
    enabled        = true
  }

  tags = {
    Name        = "rsspresso-prd"
    Environment = "prd"
    Project     = "rsspresso"
  }
}

# Lambda Execution Role
resource "aws_iam_role" "lambda_exec" {
  name = "rsspresso-lambda-exec-prd"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Action = "sts:AssumeRole"
      Effect = "Allow"
      Principal = {
        Service = "lambda.amazonaws.com"
      }
    }]
  })
}

resource "aws_iam_role_policy" "lambda_dynamodb" {
  name = "dynamodb-access"
  role = aws_iam_role.lambda_exec.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect = "Allow"
      Action = [
        "dynamodb:GetItem",
        "dynamodb:PutItem",
        "dynamodb:UpdateItem",
        "dynamodb:DeleteItem",
        "dynamodb:Query",
        "dynamodb:Scan",
        "dynamodb:BatchWriteItem"
      ]
      Resource = [
        aws_dynamodb_table.main.arn,
        "${aws_dynamodb_table.main.arn}/index/*"
      ]
    }]
  })
}

resource "aws_iam_role_policy" "lambda_bedrock" {
  name = "bedrock-access"
  role = aws_iam_role.lambda_exec.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect = "Allow"
      Action = [
        "bedrock:InvokeModel"
      ]
      Resource = [
        "arn:aws:bedrock:us-east-1::foundation-model/anthropic.claude-3-haiku-20240307-v1:0"
      ]
    }]
  })
}

resource "aws_iam_role_policy_attachment" "lambda_logs" {
  role       = aws_iam_role.lambda_exec.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

# Lambda Function
resource "aws_lambda_function" "api" {
  s3_bucket        = "rsspresso-lambda-prd-843925270284"
  s3_key           = "lambda.zip"
  function_name    = "rsspresso-api-prd"
  role            = aws_iam_role.lambda_exec.arn
  handler         = "dist/index.handler"
  runtime         = "nodejs20.x"
  timeout         = 30
  memory_size     = 512
  
  # Reserved concurrency removed - minimum unreserved concurrency must be 10

  environment {
    variables = {
      DYNAMODB_TABLE = aws_dynamodb_table.main.name
      STAGE          = "prd"
    }
  }

  tags = {
    Name        = "rsspresso-api-prd"
    Environment = "prd"
    Project     = "rsspresso"
  }
}

# Lambda Function URL
resource "aws_lambda_function_url" "api" {
  function_name      = aws_lambda_function.api.function_name
  authorization_type = "NONE" # Handled by CloudFront + custom auth

  cors {
    allow_origins     = ["*"]
    allow_methods     = ["*"]
    allow_headers     = ["content-type", "authorization"]
    max_age          = 86400
  }
}

# S3 Bucket for Static Website
resource "aws_s3_bucket" "web" {
  bucket = "rsspresso-web-prd"

  tags = {
    Name        = "rsspresso-web-prd"
    Environment = "prd"
    Project     = "rsspresso"
  }
}

resource "aws_s3_bucket_public_access_block" "web" {
  bucket = aws_s3_bucket.web.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# CloudFront Origin Access Control
resource "aws_cloudfront_origin_access_control" "s3" {
  name                              = "rsspresso-s3-oac"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

# ACM Certificate (us-east-1 for CloudFront)
resource "aws_acm_certificate" "main" {
  provider          = aws.us_east_1
  domain_name       = "rsspresso.kumagaias.com"
  subject_alternative_names = ["api.rsspresso.kumagaias.com"]
  validation_method = "DNS"

  lifecycle {
    create_before_destroy = true
  }

  tags = {
    Name        = "rsspresso-prd"
    Environment = "prd"
    Project     = "rsspresso"
  }
}

# Note: DNS validation records should be added to Route53

# CloudFront Distribution
resource "aws_cloudfront_distribution" "main" {
  enabled             = true
  is_ipv6_enabled     = true
  default_root_object = "index.html"
  price_class         = "PriceClass_100" # US, Canada, Europe only (cheapest)
  
  aliases = ["rsspresso.kumagaias.com", "api.rsspresso.kumagaias.com"]

  # S3 Origin (Static Website)
  origin {
    origin_id   = "s3"
    domain_name = aws_s3_bucket.web.bucket_regional_domain_name
    
    origin_access_control_id = aws_cloudfront_origin_access_control.s3.id
  }

  # Lambda Origin (API)
  origin {
    origin_id   = "api"
    domain_name = replace(replace(aws_lambda_function_url.api.function_url, "https://", ""), "/", "")
    
    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = "https-only"
      origin_ssl_protocols   = ["TLSv1.2"]
    }
  }

  # Default behavior (S3 - Static Website)
  default_cache_behavior {
    target_origin_id       = "s3"
    viewer_protocol_policy = "redirect-to-https"
    allowed_methods        = ["GET", "HEAD", "OPTIONS"]
    cached_methods         = ["GET", "HEAD"]
    compress               = true

    forwarded_values {
      query_string = false
      cookies {
        forward = "none"
      }
    }

    min_ttl     = 0
    default_ttl = 3600
    max_ttl     = 86400
  }

  # API behaviors (Lambda)
  ordered_cache_behavior {
    path_pattern           = "/mcp"
    target_origin_id       = "api"
    viewer_protocol_policy = "https-only"
    allowed_methods        = ["DELETE", "GET", "HEAD", "OPTIONS", "PATCH", "POST", "PUT"]
    cached_methods         = ["GET", "HEAD"]
    compress               = true

    forwarded_values {
      query_string = true
      headers      = ["Authorization"]
      cookies {
        forward = "none"
      }
    }

    min_ttl     = 0
    default_ttl = 0
    max_ttl     = 0
  }

  ordered_cache_behavior {
    path_pattern           = "/v1/*"
    target_origin_id       = "api"
    viewer_protocol_policy = "https-only"
    allowed_methods        = ["DELETE", "GET", "HEAD", "OPTIONS", "PATCH", "POST", "PUT"]
    cached_methods         = ["GET", "HEAD"]
    compress               = true

    forwarded_values {
      query_string = true
      cookies {
        forward = "none"
      }
    }

    min_ttl     = 0
    default_ttl = 300    # 5 minutes for catalog
    max_ttl     = 600    # 10 minutes for graveyard
  }

  viewer_certificate {
    acm_certificate_arn      = aws_acm_certificate.main.arn
    ssl_support_method       = "sni-only"
    minimum_protocol_version = "TLSv1.2_2021"
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  tags = {
    Name        = "rsspresso-prd"
    Environment = "prd"
    Project     = "rsspresso"
  }
}

# S3 Bucket Policy for CloudFront
resource "aws_s3_bucket_policy" "web" {
  bucket = aws_s3_bucket.web.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect = "Allow"
      Principal = {
        Service = "cloudfront.amazonaws.com"
      }
      Action   = "s3:GetObject"
      Resource = "${aws_s3_bucket.web.arn}/*"
      Condition = {
        StringEquals = {
          "AWS:SourceArn" = aws_cloudfront_distribution.main.arn
        }
      }
    }]
  })
}

# AWS Budgets Alert
resource "aws_budgets_budget" "monthly" {
  name         = "rsspresso-monthly"
  budget_type  = "COST"
  limit_amount = "5"
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 80
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.alert_email]
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.alert_email]
  }
}

# Lambda Function for Scheduled Tasks
resource "aws_lambda_function" "scheduler" {
  s3_bucket        = "rsspresso-lambda-prd-843925270284"
  s3_key           = "scheduler.zip"
  function_name    = "rsspresso-scheduler-prd"
  role            = aws_iam_role.lambda_exec.arn
  handler         = "scheduler.handler"
  runtime         = "nodejs20.x"
  timeout         = 300 # 5 minutes for batch operations
  memory_size     = 512

  environment {
    variables = {
      DYNAMODB_TABLE = aws_dynamodb_table.main.name
      STAGE          = "prd"
    }
  }

  tags = {
    Name        = "rsspresso-scheduler-prd"
    Environment = "prd"
    Project     = "rsspresso"
  }
}

# IAM Role for EventBridge Scheduler
resource "aws_iam_role" "scheduler" {
  name = "rsspresso-scheduler-prd"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Action = "sts:AssumeRole"
      Effect = "Allow"
      Principal = {
        Service = "scheduler.amazonaws.com"
      }
    }]
  })
}

resource "aws_iam_role_policy" "scheduler_lambda" {
  name = "invoke-lambda"
  role = aws_iam_role.scheduler.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect = "Allow"
      Action = "lambda:InvokeFunction"
      Resource = aws_lambda_function.scheduler.arn
    }]
  })
}

# EventBridge Scheduler: Fetch feeds (hourly)
resource "aws_scheduler_schedule" "fetch_feeds" {
  name       = "rsspresso-fetch-feeds"
  group_name = "default"

  flexible_time_window {
    mode = "OFF"
  }

  schedule_expression = "rate(1 hour)"

  target {
    arn      = aws_lambda_function.scheduler.arn
    role_arn = aws_iam_role.scheduler.arn

    input = jsonencode({
      detail = {
        taskName = "fetch-feeds"
      }
    })
  }
}

# EventBridge Scheduler: Health check (daily at 2 AM UTC)
resource "aws_scheduler_schedule" "health_check" {
  name       = "rsspresso-health-check"
  group_name = "default"

  flexible_time_window {
    mode = "OFF"
  }

  schedule_expression = "cron(0 2 * * ? *)"

  target {
    arn      = aws_lambda_function.scheduler.arn
    role_arn = aws_iam_role.scheduler.arn

    input = jsonencode({
      detail = {
        taskName = "health-check"
      }
    })
  }
}

# EventBridge Scheduler: Resurrect feeds (daily at 3 AM UTC)
resource "aws_scheduler_schedule" "resurrect_feeds" {
  name       = "rsspresso-resurrect-feeds"
  group_name = "default"

  flexible_time_window {
    mode = "OFF"
  }

  schedule_expression = "cron(0 3 * * ? *)"

  target {
    arn      = aws_lambda_function.scheduler.arn
    role_arn = aws_iam_role.scheduler.arn

    input = jsonencode({
      detail = {
        taskName = "resurrect-feeds"
      }
    })
  }
}

# Route 53 Records for Custom Domain
data "aws_route53_zone" "main" {
  name         = "kumagaias.com"
  private_zone = false
}

# A Record for rsspresso.kumagaias.com -> CloudFront
resource "aws_route53_record" "web" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "rsspresso.kumagaias.com"
  type    = "A"

  alias {
    name                   = aws_cloudfront_distribution.main.domain_name
    zone_id                = aws_cloudfront_distribution.main.hosted_zone_id
    evaluate_target_health = false
  }
}

# A Record for api.rsspresso.kumagaias.com -> CloudFront
resource "aws_route53_record" "api" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "api.rsspresso.kumagaias.com"
  type    = "A"

  alias {
    name                   = aws_cloudfront_distribution.main.domain_name
    zone_id                = aws_cloudfront_distribution.main.hosted_zone_id
    evaluate_target_health = false
  }
}
