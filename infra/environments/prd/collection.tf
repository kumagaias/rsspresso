# Discover more feeds gradually from the attributed candidate directory.
resource "aws_scheduler_schedule" "collect_feeds" {
  name       = "rsspresso-collect-feeds"
  group_name = "default"

  flexible_time_window {
    mode = "OFF"
  }

  schedule_expression = "rate(1 hour)"

  target {
    arn      = local.scheduler_arn
    role_arn = aws_iam_role.scheduler.arn
    input    = jsonencode({ detail = { taskName = "collect-feeds" } })
  }
}
