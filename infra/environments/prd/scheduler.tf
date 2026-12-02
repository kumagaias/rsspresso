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

resource "aws_lambda_function" "scheduler_ecr" {
  count            = var.lambda_image_tag == "" ? 0 : 1
  function_name    = "rsspresso-scheduler-ecr-prd"
  role             = aws_iam_role.lambda_exec.arn
  package_type     = "Image"
  image_uri        = "${aws_ecr_repository.lambda.repository_url}@${data.aws_ecr_image.lambda[0].image_digest}"
  timeout          = 300
  memory_size      = 512
  architectures    = ["x86_64"]

  image_config {
    command = ["dist/scheduler.handler"]
  }

  environment {
    variables = {
      DYNAMODB_TABLE = aws_dynamodb_table.main.name
      STAGE          = "prd"
    }
  }

  depends_on = [aws_ecr_repository_policy.lambda]

  tags = {
    Name        = "rsspresso-scheduler-ecr-prd"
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
      Resource = local.scheduler_arn
    }]
  })
}

# EventBridge Scheduler: Fetch a rotating batch of feeds every 15 minutes.
resource "aws_scheduler_schedule" "fetch_feeds" {
  name       = "rsspresso-fetch-feeds"
  group_name = "default"

  flexible_time_window {
    mode = "OFF"
  }

  schedule_expression = "rate(15 minutes)"

  target {
    arn      = local.scheduler_arn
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
    arn      = local.scheduler_arn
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
    arn      = local.scheduler_arn
    role_arn = aws_iam_role.scheduler.arn

    input = jsonencode({
      detail = {
        taskName = "resurrect-feeds"
      }
    })
  }
}
