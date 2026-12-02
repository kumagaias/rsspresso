#!/bin/bash

# Import feeds to catalog via MCP API
# Usage: ./import-feeds.sh <API_KEY>

API_KEY=$1
MCP_URL="https://rsspresso.kumagaias.com/mcp"

if [ -z "$API_KEY" ]; then
  echo "Usage: ./import-feeds.sh <API_KEY>"
  exit 1
fi

echo "🚀 Starting feed import via MCP API..."
echo ""

SUCCESS=0
SKIP=0
ERROR=0

# Read feeds from JSON file
FEEDS=$(cat src/scripts/seedCatalog.json | jq -c '.[]')

for feed in $FEEDS; do
  URL=$(echo $feed | jq -r '.url')
  TOPICS=$(echo $feed | jq -c '.topics')
  
  echo "📡 Importing: $URL"
  
  RESPONSE=$(curl -s -X POST "$MCP_URL" \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer $API_KEY" \
    -d "{
      \"jsonrpc\":\"2.0\",
      \"id\":1,
      \"method\":\"tools/call\",
      \"params\":{
        \"name\":\"submit_feed\",
        \"arguments\":{\"url\":\"$URL\",\"topics\":$TOPICS}
      }
    }")
  
  # Check if feed already exists
  if echo "$RESPONSE" | grep -q "already exists"; then
    echo "   ⏭️  Already exists"
    ((SKIP++))
  elif echo "$RESPONSE" | grep -q "feedId"; then
    FEED_ID=$(echo "$RESPONSE" | jq -r '.result.content[0].text' | jq -r '.feedId')
    echo "   ✅ Added: $FEED_ID"
    ((SUCCESS++))
  else
    ERROR_MSG=$(echo "$RESPONSE" | jq -r '.error.message // "Unknown error"')
    echo "   ❌ Failed: $ERROR_MSG"
    ((ERROR++))
  fi
  
  # Rate limiting: wait 1 second between requests
  sleep 1
done

echo ""
echo "📊 Import Summary:"
echo "   ✅ Successfully added: $SUCCESS"
echo "   ⏭️  Already existed: $SKIP"
echo "   ❌ Failed: $ERROR"
echo "   📦 Total attempted: $(echo "$FEEDS" | wc -l | tr -d ' ')"
