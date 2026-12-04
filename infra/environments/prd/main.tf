terraform {
  required_version = ">= 1.0"

  backend "s3" {
    bucket       = "rsspresso-prd-tfstate"
    key          = "rsspresso/prd/terraform.tfstate"
    region       = "ap-northeast-1"
    encrypt      = true
    use_lockfile = true
  }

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

data "aws_caller_identity" "current" {}

# DynamoDB Table
resource "aws_dynamodb_table" "main" {
  name         = "rsspresso-prd"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "PK"
  range_key    = "SK"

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

# One immutable image serves the API and scheduled RSS workers.
resource "aws_ecr_repository" "lambda" {
  name                 = "rsspresso-lambda-prd"
  image_tag_mutability = "IMMUTABLE"

  image_scanning_configuration {
    scan_on_push = true
  }

  encryption_configuration {
    encryption_type = "AES256"
  }

  tags = {
    Name        = "rsspresso-lambda-prd"
    Environment = "prd"
    Project     = "rsspresso"
  }
}

resource "aws_ecr_lifecycle_policy" "lambda" {
  repository = aws_ecr_repository.lambda.name

  policy = jsonencode({
    rules = [
      {
        rulePriority = 1
        description  = "Keep the most recently pushed Lambda images"
        selection = {
          tagStatus   = "any"
          countType   = "imageCountMoreThan"
          countNumber = var.lambda_image_retention_count
        }
        action = { type = "expire" }
      }
    ]
  })
}

resource "aws_ecr_repository_policy" "lambda" {
  repository = aws_ecr_repository.lambda.name

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid       = "AllowLambdaToReadRsspressoImages"
      Effect    = "Allow"
      Principal = { Service = "lambda.amazonaws.com" }
      Action    = ["ecr:BatchGetImage", "ecr:GetDownloadUrlForLayer"]
      Condition = {
        StringEquals = { "aws:SourceAccount" = data.aws_caller_identity.current.account_id }
        ArnLike = {
          "aws:SourceArn" = "arn:aws:lambda:${var.aws_region}:${data.aws_caller_identity.current.account_id}:function:rsspresso-*-prd"
        }
      }
    }]
  })
}

data "aws_ecr_image" "lambda" {
  count           = var.lambda_image_tag == "" ? 0 : 1
  repository_name = aws_ecr_repository.lambda.name
  image_tag       = var.lambda_image_tag
}

locals {
  api_function_url = var.lambda_image_tag == "" ? aws_lambda_function_url.api.function_url : aws_lambda_function_url.api_ecr[0].function_url
  scheduler_arn    = var.lambda_image_tag == "" ? aws_lambda_function.scheduler.arn : aws_lambda_function.scheduler_ecr[0].arn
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
        "dynamodb:BatchGetItem",
        "dynamodb:PutItem",
        "dynamodb:UpdateItem",
        "dynamodb:DeleteItem",
        "dynamodb:Query",
        "dynamodb:Scan",
        "dynamodb:BatchWriteItem",
        "dynamodb:TransactWriteItems"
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
        "arn:aws:bedrock:ap-northeast-1:${data.aws_caller_identity.current.account_id}:inference-profile/apac.amazon.nova-micro-v1:0",
        "arn:aws:bedrock:ap-northeast-1::foundation-model/amazon.nova-micro-v1:0",
        "arn:aws:bedrock:ap-northeast-2::foundation-model/amazon.nova-micro-v1:0",
        "arn:aws:bedrock:ap-northeast-3::foundation-model/amazon.nova-micro-v1:0",
        "arn:aws:bedrock:ap-south-1::foundation-model/amazon.nova-micro-v1:0",
        "arn:aws:bedrock:ap-southeast-1::foundation-model/amazon.nova-micro-v1:0",
        "arn:aws:bedrock:ap-southeast-2::foundation-model/amazon.nova-micro-v1:0"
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
  s3_bucket     = "rsspresso-lambda-prd-843925270284"
  s3_key        = "lambda.zip"
  function_name = "rsspresso-api-prd"
  role          = aws_iam_role.lambda_exec.arn
  handler       = "dist/index.handler"
  runtime       = "nodejs22.x"
  timeout       = 30
  memory_size   = 512

  # Reserved concurrency removed - minimum unreserved concurrency must be 10

  environment {
    variables = merge({
      DYNAMODB_TABLE         = aws_dynamodb_table.main.name
      STAGE                  = "prd"
      BEDROCK_REGION         = var.aws_region
      BEDROCK_MODEL_ID       = "apac.amazon.nova-micro-v1:0"
      EMAIL_TOKEN_ENABLED    = tostring(var.email_token_enabled)
      COGNITO_USER_POOL_ID   = aws_cognito_user_pool.rsspresso.id
      COGNITO_CLIENT_ID      = var.cognito_login_enabled ? aws_cloudformation_stack.cognito_client[0].outputs["ClientId"] : ""
      COGNITO_BROKER_ENABLED = tostring(var.cognito_login_enabled)
      MAGIC_LOGIN_ENABLED    = tostring(var.magic_login_enabled)
    }, var.mcp_oauth_enabled ? {
      MCP_OAUTH_ENABLED  = "true"
      MCP_OAUTH_RESOURCE = local.mcp_oauth_resource
      MCP_OAUTH_SCOPE    = local.mcp_oauth_scope
    } : {})
  }

  tags = {
    Name        = "rsspresso-api-prd"
    Environment = "prd"
    Project     = "rsspresso"
  }
}

# PackageType cannot be changed in place. Keep the ZIP function for rollback
# while Terraform creates the ECR-backed function under a new name.
resource "aws_lambda_function" "api_ecr" {
  count         = var.lambda_image_tag == "" ? 0 : 1
  function_name = "rsspresso-api-ecr-prd"
  role          = aws_iam_role.lambda_exec.arn
  package_type  = "Image"
  image_uri     = "${aws_ecr_repository.lambda.repository_url}@${data.aws_ecr_image.lambda[0].image_digest}"
  timeout       = 60
  memory_size   = 512
  architectures = ["x86_64"]

  environment {
    variables = merge({
      DYNAMODB_TABLE         = aws_dynamodb_table.main.name
      STAGE                  = "prd"
      BEDROCK_REGION         = var.aws_region
      BEDROCK_MODEL_ID       = "apac.amazon.nova-micro-v1:0"
      EMAIL_TOKEN_ENABLED    = tostring(var.email_token_enabled)
      COGNITO_USER_POOL_ID   = aws_cognito_user_pool.rsspresso.id
      COGNITO_CLIENT_ID      = var.cognito_login_enabled ? aws_cloudformation_stack.cognito_client[0].outputs["ClientId"] : ""
      COGNITO_BROKER_ENABLED = tostring(var.cognito_login_enabled)
      MAGIC_LOGIN_ENABLED    = tostring(var.magic_login_enabled)
    }, var.mcp_oauth_enabled ? {
      MCP_OAUTH_ENABLED  = "true"
      MCP_OAUTH_RESOURCE = local.mcp_oauth_resource
      MCP_OAUTH_SCOPE    = local.mcp_oauth_scope
    } : {})
  }

  depends_on = [aws_ecr_repository_policy.lambda]

  tags = {
    Name        = "rsspresso-api-ecr-prd"
    Environment = "prd"
    Project     = "rsspresso"
  }
}

# Lambda Function URL
resource "aws_lambda_function_url" "api" {
  function_name      = aws_lambda_function.api.function_name
  authorization_type = "NONE"

  # CORS disabled here - CloudFront will handle CORS to avoid duplicate headers
}

resource "aws_lambda_function_url" "api_ecr" {
  count              = var.lambda_image_tag == "" ? 0 : 1
  function_name      = aws_lambda_function.api_ecr[0].function_name
  authorization_type = "NONE"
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
