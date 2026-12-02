# Web Chat

The web chat helps visitors search the shared feed catalog or discover new feeds without configuring MCP. It is available from the homepage and at `/chat.html`.

## How Discovery Works

1. The browser sends a message to `POST /v1/chat`.
2. If the message contains a website URL, the backend searches that site directly. Otherwise, Amazon Bedrock Nova Micro classifies the request and may suggest up to four publisher homepages. These are model suggestions, not live web search results; each is checked for an actual feed.
3. The backend fetches candidate pages and accepts only feeds that parse as valid RSS or Atom. It returns at most six verified results with title, URL, description, and topics. Bedrock proposes sites; it does not verify feeds or save them.
4. A visitor can select **Add to index**. The browser sends the feed URL and optional topics to `POST /v1/feeds`. The backend fetches and validates it again before storing it in the shared catalog. Existing URLs are reported as already added.

Search requests use the existing catalog. Topics are free-form strings; the handler limits them to three for chat searches and five when saving a feed.

## API

### `POST /v1/chat`

Request:

```json
{
  "message": "Find Japanese climate research feeds",
  "language": "en"
}
```

`message` is required and limited to 1,000 characters. `language` may be `en` or `ja`; when omitted, the API infers Japanese from Japanese scripts and otherwise uses English. The browser detects Japanese or English from each message and asks the assistant to reply in that language.

Response:

```json
{
  "response": "These feeds passed RSS/Atom validation.",
  "action": "discover",
  "feeds": [
    {
      "title": "Example Research Blog",
      "url": "https://example.org/feed.xml",
      "description": "Updates from the research group.",
      "topics": ["climate research"],
      "verified": true
    }
  ],
  "topics": ["climate research"]
}
```

`action` is `answer`, `search`, or `discover`. A feed is included only after the backend validates it.

### `POST /v1/feeds`

Request:

```json
{
  "url": "https://example.org/feed.xml",
  "topics": ["climate research"]
}
```

On success, the response contains `feedId`, `title`, `url`, `description`, `topics`, and `existing`. The endpoint returns `422` if the URL does not provide a valid RSS or Atom feed. The URL is checked again when saved; a chat result alone never changes the catalog.

## Limits and Errors

- Chat allows 10 requests per IP per hour. Adding feeds has a separate limit of 10 per IP per hour. Each also has an aggregate limit of 1,000 requests per hour; MCP has an aggregate limit of 5,000 per hour.
- Limits use atomic DynamoDB counters. If the counter store is unavailable, the API fails closed with `503`.
- Invalid request fields or oversized messages return `400`; a rejected feed returns `422`; throttling returns `429` with `Retry-After`.
- The browser uses the same origin as the site and renders API-provided content as text.

## Local Files

- `backend/src/handlers/chat.ts` — chat search/discovery orchestration.
- `backend/src/lib/chat-ai.ts` — Bedrock prompt and structured response parsing.
- `backend/src/lib/feed-discovery.ts` — bounded feed discovery and validation.
- `backend/src/handlers/discover.ts` — feed validation and catalog submission.
- `backend/src/index.ts` — HTTP routes and request limits.
- `frontend/chat-ui.js` — homepage and standalone chat UI.
- `frontend/chat.html` — standalone chat page.

## Deployment Status

The repository contains the implementation, but these local changes have not been deployed. Production deployment remains manual; see [Deployment Guide](DEPLOYMENT.md). GitHub Actions is not configured.
