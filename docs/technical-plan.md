# Hot Spot Monitor Technical Plan

## MCP Research Notes

This plan is based on fresh documentation checks through the configured MCP tools.

### React + Vite

Source checked with Context7: Vite docs.

Key implementation notes:

- Use Vite environment variables through `import.meta.env`.
- Client-exposed variables must use the `VITE_` prefix.
- Use a dev-server proxy for `/api` and `/events` to the Express backend.
- TypeScript config should use modern Vite settings such as `moduleResolution: "bundler"` and `jsx: "react-jsx"`.

### Tailwind CSS

Source checked with Context7: Tailwind CSS docs.

Key implementation notes:

- Use Tailwind v4 style integration with `@tailwindcss/vite`.
- Install `tailwindcss` and `@tailwindcss/vite`.
- Add the Vite plugin in `vite.config.ts`.
- Import Tailwind with `@import "tailwindcss";` in the main CSS file.

### Express

Source checked with Context7: Express docs.

Key implementation notes:

- Use `express.json()` for JSON body parsing.
- Organize APIs with `express.Router()`.
- Use a four-argument error middleware for centralized error handling.
- Return JSON with `res.json()` and appropriate HTTP status codes.

### OpenRouter

Sources checked with Firecrawl:

- https://openrouter.ai/docs/quickstart
- https://openrouter.ai/docs/api/api-reference/chat/send-chat-completion-request

Key implementation notes:

- Base URL: `https://openrouter.ai/api/v1`
- Chat endpoint: `POST /chat/completions`
- Authorization: `Authorization: Bearer <OPENROUTER_API_KEY>`
- Optional headers:
  - `HTTP-Referer`
  - `X-OpenRouter-Title`
- Request shape is OpenAI-compatible: `model`, `messages`, and optional generation parameters.
- The model is manually switchable in the web UI and constrained to the approved OpenRouter model list.

### TwitterAPI.io

Source checked with Firecrawl:

- https://docs.twitterapi.io/api-reference/endpoint/tweet_advanced_search

Key implementation notes:

- Advanced Search endpoint: `GET https://api.twitterapi.io/twitter/tweet/advanced_search`
- Required auth header: `X-API-Key: <api-key>`
- Query parameters:
  - `query`: required search expression.
  - `queryType`: required, `Latest` or `Top`; default behavior is Latest.
  - `cursor`: optional pagination cursor; first page is empty.
- Response contains:
  - `tweets[]`
  - `has_next_page`
  - `next_cursor`
- Tweet fields include `id`, `url`, `text`, `createdAt`, engagement counts, and `author` metadata.
- Documentation notes that each page returns up to about 20 tweets and may filter ads/non-tweets.

### Browser Notifications

Source checked with Firecrawl:

- https://developer.mozilla.org/en-US/docs/Web/API/Notification

Key implementation notes:

- Check `Notification.permission`.
- Request permission from a user gesture.
- Create notifications with `new Notification(title, options)`.
- Notifications require a secure context in production.
- Browser support varies; Safari has partial limitations for some properties.

### Server-Sent Events

Source checked with Firecrawl:

- https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events

Key implementation notes:

- Frontend receives events through `new EventSource(url)`.
- Backend must respond with `Content-Type: text/event-stream`.
- Use `Cache-Control: no-cache`.
- Send events as UTF-8 text blocks separated by two newlines.
- Named events use:

```text
event: alert
data: {"id":"..."}

```

- A comment line can be sent periodically as keep-alive.
- EventSource reconnects automatically unless closed.
- SSE is one-way, which fits notification delivery.

### Nodemailer SMTP

Source checked with Firecrawl:

- https://nodemailer.com/smtp

Key implementation notes:

- Use `nodemailer.createTransport(options)`.
- SMTP configuration should come from environment variables.
- Use `sendMail()` for alert messages.
- Verify SMTP configuration during startup or via a settings test endpoint.

### SQLite

Source checked with Firecrawl:

- https://www.npmjs.com/package/better-sqlite3

Key implementation notes:

- Use `better-sqlite3` for this lightweight tool.
- Open with `Database("path/to/db.sqlite")`.
- Use prepared statements with `prepare()`.
- Use `get()`, `all()`, and `run()` for reads and writes.
- Use transactions for grouped writes.

## Architecture

```mermaid
flowchart LR
  UI["React + Vite UI"] --> API["Express API"]
  UI --> SSE["SSE /events"]
  API --> DB["SQLite"]
  Scheduler["Hourly scheduler"] --> Sources["Source collectors"]
  Sources --> Web["Web search/crawl"]
  Sources --> X["TwitterAPI.io"]
  Sources --> Trusted["Official/RSS/GitHub sources"]
  Sources --> DB
  Scheduler --> Judge["OpenRouter AI judge"]
  Judge --> DB
  DB --> Notifier["Notification service"]
  Notifier --> SSE
  Notifier --> Email["SMTP email"]
```

## Backend Modules

Suggested layout:

```text
server/
  src/
    app.ts
    index.ts
    config/env.ts
    db/
      connection.ts
      schema.ts
      repositories.ts
    routes/
      monitors.ts
      alerts.ts
      sources.ts
      settings.ts
      events.ts
    services/
      scheduler.ts
      monitorRunner.ts
      aiJudge.ts
      notificationService.ts
      emailService.ts
    sources/
      webSearchSource.ts
      twitterApiSource.ts
      trustedSource.ts
    utils/
      dedupe.ts
      rateLimit.ts
      logger.ts
```

## Frontend Modules

Suggested layout:

```text
client/
  src/
    app/
      App.tsx
    components/
      Shell.tsx
      RadarPanel.tsx
      MonitorForm.tsx
      AlertInbox.tsx
      SourceBadge.tsx
      ScoreMeter.tsx
    hooks/
      useEventStream.ts
      useNotifications.ts
      useApi.ts
    pages/
      Dashboard.tsx
      Monitors.tsx
      Alerts.tsx
      Settings.tsx
    styles/
      index.css
```

## Database Draft

Tables:

- `monitors`
  - `id`
  - `keyword`
  - `scope`
  - `sources`
  - `enabled`
  - `browserNotifications`
  - `emailNotifications`
  - `threshold`
  - `createdAt`
  - `updatedAt`

- `candidates`
  - `id`
  - `monitorId`
  - `sourceType`
  - `sourceName`
  - `externalId`
  - `url`
  - `title`
  - `content`
  - `author`
  - `publishedAt`
  - `discoveredAt`
  - `metricsJson`
  - `dedupeKey`

- `judgements`
  - `id`
  - `candidateId`
  - `relevanceScore`
  - `hotnessScore`
  - `credibilityScore`
  - `fakeRiskScore`
  - `shouldNotify`
  - `reason`
  - `contentAngle`
  - `tagsJson`
  - `rawJson`
  - `createdAt`

- `alerts`
  - `id`
  - `monitorId`
  - `candidateId`
  - `judgementId`
  - `title`
  - `summary`
  - `url`
  - `status`
  - `createdAt`

- `notification_deliveries`
  - `id`
  - `alertId`
  - `channel`
  - `status`
  - `error`
  - `createdAt`

- `app_settings`
  - `key`
  - `value`
  - `updatedAt`

## API Draft

Monitor APIs:

- `GET /api/monitors`
- `POST /api/monitors`
- `PATCH /api/monitors/:id`
- `DELETE /api/monitors/:id`
- `POST /api/monitors/:id/run`

Alert APIs:

- `GET /api/alerts`
- `PATCH /api/alerts/:id/read`

Source APIs:

- `GET /api/sources/health`
- `POST /api/sources/test`

Settings APIs:

- `GET /api/settings`
- `POST /api/settings/test-email`

Realtime:

- `GET /events`
- Emits named events:
  - `connected`
  - `alert`
  - `run_status`

## Environment Variables

```env
PORT=3001
CLIENT_ORIGIN=http://localhost:5173
DATABASE_PATH=./data/hot-spot-monitor.sqlite

OPENROUTER_API_KEY=
OPENROUTER_MODEL=deepseek/deepseek-v4-flash
OPENROUTER_SITE_URL=http://localhost:5173
OPENROUTER_APP_TITLE=Hot Spot Monitor

TWITTERAPI_IO_KEY=

SMTP_HOST=
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=
SMTP_PASS=
MAIL_FROM=
MAIL_TO=

CHECK_INTERVAL_MINUTES=60
WEB_SEARCH_MIN_INTERVAL_SECONDS=30
```

## AI Judgement Contract

The backend should ask OpenRouter for strict JSON. The model is configurable from the approved list:

- `deepseek/deepseek-v4-flash` (default)
- `anthropic/claude-opus-4.8`
- `deepseek/deepseek-v4-pro`
- `z-ai/glm-5.2`

Expected response:

```json
{
  "relevanceScore": 0,
  "hotnessScore": 0,
  "credibilityScore": 0,
  "fakeRiskScore": 0,
  "shouldNotify": false,
  "reason": "",
  "contentAngle": "",
  "tags": []
}
```

Scoring convention:

- Scores are 0 to 100.
- `shouldNotify` should be true only when relevance and credibility pass threshold and fake risk is not high.
- The explanation should be concise Chinese suitable for a blogger reviewing many alerts.

## Web Search And Crawl Strategy

Because the requirement avoids a dedicated web-search API for MVP, the web source should be conservative:

- Query a small set of search/result pages or known public pages.
- Use a descriptive user agent.
- Respect per-source frequency limits.
- Timeout each request.
- Store source URL and discovery time.
- Avoid aggressive crawling.
- Prefer RSS or official pages where available.

Implementation can begin with:

- DuckDuckGo HTML search fallback, if reachable.
- Official RSS/changelog URLs as trusted sources.
- Configurable URL list for later expansion.

## Development Steps

1. Create project scaffold
   - Root package scripts.
   - `client` Vite React app.
   - `server` Express app.
   - Shared TypeScript settings where useful.

2. Add backend foundation
   - Environment loading.
   - SQLite connection and schema migration.
   - Express routes and error handling.
   - SSE event broker.

3. Add monitor CRUD
   - API endpoints.
   - Frontend monitor form and list.
   - SQLite persistence.

4. Add source collectors
   - TwitterAPI.io Advanced Search collector.
   - Web search/crawl collector with rate limits.
   - Trusted source collector.
   - Candidate normalization and dedupe.

5. Add OpenRouter AI judge
   - Configurable model from the approved list.
   - Structured JSON prompt.
   - Parse, validate, store judgement.
   - Fail gracefully when API key is missing.

6. Add notifications
   - Alert creation.
   - SSE push.
   - Browser Notification API integration.
   - Nodemailer SMTP delivery and test endpoint.

7. Build distinctive responsive UI
   - Dashboard/radar overview.
   - Monitor management.
   - Alert inbox.
   - Source health/settings.
   - Loading, error, empty states.

8. Testing and verification
   - Backend unit/smoke tests for AI parsing, dedupe, DB writes, and SSE broker.
   - Manual run check.
   - Browser verification for desktop and mobile widths.
   - Email test endpoint.

9. Agent Skill
   - Create skill folder after web version works.
   - Write `SKILL.md`.
   - Include usage workflow and API safety rules.
   - Add 2-3 realistic eval prompts.
   - Run skill checks or a lightweight manual verification flow.

## Open Decisions

The following decisions remain intentionally open or pending:

- Exact initial trusted-source list.
- Exact SMTP provider.
- Whether web search should use DuckDuckGo HTML first or a configurable source list first.
- Whether the Agent Skill should call the local backend APIs or describe a standalone monitoring workflow.

## Next Development Action

After this document is accepted, the next action is to scaffold the React/Vite/Tailwind frontend and Express/SQLite backend, then implement a minimal vertical slice:

1. Add a monitor.
2. Manually run a check.
3. Create a mocked candidate if external keys are missing.
4. Push an SSE alert to the frontend.
5. Show browser notification after permission is granted.
