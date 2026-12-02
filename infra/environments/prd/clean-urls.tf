resource "aws_cloudfront_function" "clean_urls" {
  name    = "rsspresso-clean-urls"
  runtime = "cloudfront-js-2.0"
  comment = "Map extensionless site paths to static HTML"
  publish = true
  code    = file("${path.module}/clean-urls.js")
}
