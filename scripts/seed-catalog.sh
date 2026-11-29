#!/bin/bash

# Seed catalog with popular RSS feeds
# Usage: ./seed-catalog.sh <API_KEY> <LAMBDA_URL>

set -e

API_KEY="${1:-00f37fd3-1dd5-4cb9-b3a5-6ae4042b679b}"
LAMBDA_URL="${2:-https://axeb226voy5hl6oy3uclwurrxm0cnboz.lambda-url.ap-northeast-1.on.aws}"

echo "🌱 Seeding rsspresso catalog..."
echo "API Key: ${API_KEY:0:8}..."
echo "Lambda URL: $LAMBDA_URL"
echo ""

# Function to call MCP tool
call_tool() {
  local tool_name=$1
  local args=$2
  
  curl -s -X POST "$LAMBDA_URL/mcp" \
    -H "Authorization: Bearer $API_KEY" \
    -H "Content-Type: application/json" \
    -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"tools/call\",\"params\":{\"name\":\"$tool_name\",\"arguments\":$args}}" \
    | jq -r '.result.content[0].text // .error // "Unknown error"'
}

# Popular programming feeds
echo "📚 Adding programming feeds..."

# Rust
echo "  - Rust Blog"
call_tool "submit_feed" '{"url":"https://blog.rust-lang.org/feed.xml","topics":["rust","programming"]}'
sleep 1

# JavaScript/Node
echo "  - Node.js Blog"
call_tool "submit_feed" '{"url":"https://nodejs.org/en/feed/blog.xml","topics":["javascript","nodejs","programming"]}'
sleep 1

# Python
echo "  - Python Insider"
call_tool "submit_feed" '{"url":"https://blog.python.org/feeds/posts/default","topics":["python","programming"]}'
sleep 1

# Go
echo "  - Go Blog"
call_tool "submit_feed" '{"url":"https://go.dev/blog/feed.atom","topics":["golang","programming"]}'
sleep 1

# General tech
echo "📰 Adding tech news feeds..."

# Hacker News
echo "  - Hacker News"
call_tool "submit_feed" '{"url":"https://news.ycombinator.com/rss","topics":["tech","news"]}'
sleep 1

# GitHub Blog
echo "  - GitHub Blog"
call_tool "submit_feed" '{"url":"https://github.blog/feed/","topics":["github","tech","devops"]}'
sleep 1

# Dev.to
echo "  - Dev.to"
call_tool "submit_feed" '{"url":"https://dev.to/feed","topics":["programming","web","community"]}'
sleep 1

# AWS
echo "  - AWS News Blog"
call_tool "submit_feed" '{"url":"https://aws.amazon.com/blogs/aws/feed/","topics":["aws","cloud","devops"]}'
sleep 1

# AI/ML
echo "🤖 Adding AI/ML feeds..."

# OpenAI
echo "  - OpenAI Blog"
call_tool "submit_feed" '{"url":"https://openai.com/blog/rss/","topics":["ai","ml","openai"]}'
sleep 1

# Google AI
echo "  - Google AI Blog"
call_tool "submit_feed" '{"url":"https://blog.research.google/feeds/posts/default","topics":["ai","ml","google"]}'
sleep 1

# Design
echo "🎨 Adding design feeds..."

# Smashing Magazine
echo "  - Smashing Magazine"
call_tool "submit_feed" '{"url":"https://www.smashingmagazine.com/feed/","topics":["design","web","ux"]}'
sleep 1

# A List Apart
echo "  - A List Apart"
call_tool "submit_feed" '{"url":"https://alistapart.com/main/feed/","topics":["design","web","content"]}'
sleep 1

# DevOps
echo "⚙️  Adding DevOps feeds..."

# Kubernetes Blog
echo "  - Kubernetes Blog"
call_tool "submit_feed" '{"url":"https://kubernetes.io/feed.xml","topics":["kubernetes","devops","cloud"]}'
sleep 1

# Docker Blog
echo "  - Docker Blog"
call_tool "submit_feed" '{"url":"https://www.docker.com/blog/feed/","topics":["docker","devops","containers"]}'
sleep 1

# Security
echo "🔒 Adding security feeds..."

# Krebs on Security
echo "  - Krebs on Security"
call_tool "submit_feed" '{"url":"https://krebsonsecurity.com/feed/","topics":["security","infosec"]}'
sleep 1

# Mozilla Security Blog
echo "  - Mozilla Security Blog"
call_tool "submit_feed" '{"url":"https://blog.mozilla.org/security/feed/","topics":["security","mozilla"]}'
sleep 1

# Startup/Business
echo "💼 Adding startup/business feeds..."

# TechCrunch
echo "  - TechCrunch"
call_tool "submit_feed" '{"url":"https://techcrunch.com/feed/","topics":["startup","business","tech"]}'
sleep 1

# Y Combinator
echo "  - Y Combinator"
call_tool "submit_feed" '{"url":"https://www.ycombinator.com/blog/feed","topics":["startup","vc","business"]}'
sleep 1

# Japanese tech
echo "🇯🇵 Adding Japanese feeds..."

# Publickey
echo "  - Publickey"
call_tool "submit_feed" '{"url":"https://www.publickey1.jp/atom.xml","topics":["tech","news","japan"]}'
sleep 1

# Qiita
echo "  - Qiita"
call_tool "submit_feed" '{"url":"https://qiita.com/popular-items/feed","topics":["programming","japan","community"]}'
sleep 1

echo ""
echo "✅ Catalog seeding complete!"
echo "📊 Total feeds added: 20"
echo ""
echo "Test with:"
echo "  curl -s '$LAMBDA_URL/v1/catalog' | jq '.items | length'"
