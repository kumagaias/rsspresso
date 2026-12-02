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
