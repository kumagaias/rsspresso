resource "aws_iam_role" "login_challenge" {
  count = var.magic_login_resources_enabled ? 1 : 0
  name  = "rsspresso-login-challenge-prd"
  assume_role_policy = jsonencode({
    Version   = "2012-10-17"
    Statement = [{ Effect = "Allow", Principal = { Service = "lambda.amazonaws.com" }, Action = "sts:AssumeRole" }]
  })
}

resource "aws_iam_role_policy_attachment" "login_logs" {
  count      = var.magic_login_resources_enabled ? 1 : 0
  role       = aws_iam_role.login_challenge[0].name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

resource "aws_iam_role_policy" "login_challenge" {
  count = var.magic_login_resources_enabled ? 1 : 0
  name  = "rsspresso-login-challenge"
  role  = aws_iam_role.login_challenge[0].id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      { Effect = "Allow", Action = ["dynamodb:PutItem", "dynamodb:UpdateItem", "dynamodb:GetItem"], Resource = aws_dynamodb_table.main.arn, Condition = { "ForAllValues:StringLike" = { "dynamodb:LeadingKeys" = ["LOGIN#*"] }, Null = { "dynamodb:LeadingKeys" = "false" } } },
      { Effect = "Allow", Action = ["ses:SendEmail"], Resource = aws_sesv2_email_identity.rsspresso.arn, Condition = { StringEquals = { "ses:FromAddress" = "noreply@rsspresso.kumagaias.com" } } },
      { Effect = "Allow", Action = ["cognito-idp:DescribeUserPoolClient"], Resource = aws_cognito_user_pool.rsspresso.arn }
    ]
  })
}

resource "aws_lambda_function" "login_challenge" {
  count         = var.magic_login_resources_enabled ? 1 : 0
  function_name = "rsspresso-login-challenge-prd"
  role          = aws_iam_role.login_challenge[0].arn
  package_type  = "Image"
  image_uri     = "${aws_ecr_repository.lambda.repository_url}@${data.aws_ecr_image.lambda[0].image_digest}"
  timeout       = 20
  memory_size   = 256
  architectures = ["x86_64"]

  image_config { command = ["dist/login-trigger.handler"] }
  environment { variables = { DYNAMODB_TABLE = aws_dynamodb_table.main.name, COGNITO_EXPECTED_CLIENT_NAME = "rsspresso-private-prd" } }
  lifecycle {
    precondition {
      condition     = var.lambda_image_tag != "" && aws_sesv2_email_identity.rsspresso.verified_for_sending_status
      error_message = "A container image and verified SES identity are required."
    }
  }
}

resource "aws_lambda_permission" "login_cognito" {
  count          = var.magic_login_resources_enabled ? 1 : 0
  statement_id   = "AllowCognitoCustomLogin"
  action         = "lambda:InvokeFunction"
  function_name  = aws_lambda_function.login_challenge[0].function_name
  principal      = "cognito-idp.amazonaws.com"
  source_account = data.aws_caller_identity.current.account_id
  source_arn     = aws_cognito_user_pool.rsspresso.arn
}
