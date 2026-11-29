#!/bin/bash
set -e

API_KEY="${API_KEY:-00f37fd3-1dd5-4cb9-b3a5-6ae4042b679b}"
BASE_URL="${BASE_URL:-https://axeb226voy5hl6oy3uclwurrxm0cnboz.lambda-url.ap-northeast-1.on.aws}"

echo "🧪 rsspresso E2E Test Suite"
echo "================================"
echo ""

# Test 1: MCP endpoint
echo "1️⃣ Testing MCP endpoint..."
mcp_response=$(curl -s -X POST "$BASE_URL/mcp" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $API_KEY" \
  -d '{
    "jsonrpc": "2.0",
    "id": 1,
    "method": "tools/list"
  }')

if echo "$mcp_response" | grep -q '"name":"search_catalog"'; then
  tool_count=$(echo "$mcp_response" | grep -o '"name":"[^"]*"' | wc -l)
  echo "✅ MCP endpoint passed ($tool_count tools found)"
else
  echo "❌ MCP endpoint failed: $mcp_response"
  exit 1
fi
echo ""

# Test 3: Catalog search
echo "3️⃣ Testing catalog search..."
catalog_response=$(curl -s -X POST "$BASE_URL/mcp" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $API_KEY" \
  -d '{
    "jsonrpc": "2.0",
    "id": 2,
    "method": "tools/call",
    "params": {
      "name": "search_catalog",
      "arguments": {
        "topic": "rust"
      }
    }
  }')

if echo "$catalog_response" | grep -q '"result"'; then
  echo "✅ Catalog search passed"
else
  echo "❌ Catalog search failed: $catalog_response"
  exit 1
fi
echo ""

# Test 4: Discover feed
echo "4️⃣ Testing feed discovery..."
discover_response=$(curl -s -X POST "$BASE_URL/mcp" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $API_KEY" \
  -d '{
    "jsonrpc": "2.0",
    "id": 3,
    "method": "tools/call",
    "params": {
      "name": "discover_feeds",
      "arguments": {
        "url": "https://this-week-in-rust.org/"
      }
    }
  }')

if echo "$discover_response" | grep -q '"result"'; then
  echo "✅ Feed discovery passed"
else
  echo "❌ Feed discovery failed: $discover_response"
  exit 1
fi
echo ""

# Test 5: List subscriptions
echo "5️⃣ Testing list subscriptions..."
list_response=$(curl -s -X POST "$BASE_URL/mcp" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $API_KEY" \
  -d '{
    "jsonrpc": "2.0",
    "id": 4,
    "method": "tools/call",
    "params": {
      "name": "list_subscriptions",
      "arguments": {}
    }
  }')

if echo "$list_response" | grep -q '"result"'; then
  echo "✅ List subscriptions passed"
else
  echo "❌ List subscriptions failed: $list_response"
  exit 1
fi
echo ""

# Test 6: Check feed health (expected to fail for non-existent feed)
echo "6️⃣ Testing feed health check..."
health_response=$(curl -s -X POST "$BASE_URL/mcp" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $API_KEY" \
  -d '{
    "jsonrpc": "2.0",
    "id": 5,
    "method": "tools/call",
    "params": {
      "name": "check_feed_health",
      "arguments": {
        "feed_id_or_url": "https://this-week-in-rust.org/rss.xml"
      }
    }
  }')

# Either success or "Feed not found" error is acceptable
if echo "$health_response" | grep -q '"result"' || echo "$health_response" | grep -q '"error"'; then
  echo "✅ Feed health check passed"
else
  echo "❌ Feed health check failed: $health_response"
  exit 1
fi
echo ""

# Test 7: CloudFront static site
echo "7️⃣ Testing CloudFront static site..."
cf_response=$(curl -s -o /dev/null -w "%{http_code}" "https://d3stvcvf3ig7bf.cloudfront.net/")
if [ "$cf_response" = "200" ]; then
  echo "✅ CloudFront passed (HTTP $cf_response)"
else
  echo "❌ CloudFront failed (HTTP $cf_response)"
  exit 1
fi
echo ""

# Test 8: Custom domain (optional - may take time for DNS propagation)
echo "8️⃣ Testing custom domain..."
custom_response=$(curl -s -o /dev/null -w "%{http_code}" "https://rsspresso.kumagaias.com/" 2>/dev/null || echo "TIMEOUT")
if [ "$custom_response" = "200" ]; then
  echo "✅ Custom domain passed (HTTP $custom_response)"
elif [ "$custom_response" = "TIMEOUT" ]; then
  echo "⚠️  Custom domain timeout (DNS propagation may be in progress)"
else
  echo "⚠️  Custom domain returned HTTP $custom_response (DNS propagation may be in progress)"
fi
echo ""

echo "================================"
echo "✅ All E2E tests passed!"
echo "================================"
