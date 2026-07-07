---
name: hot-spot-monitor
description: Use this skill whenever the user wants an AI agent to monitor keywords, discover AI/programming hot spots, check latest AI model or coding-agent updates, triage multi-source trend signals, trigger the local Hot Spot Monitor web app, or summarize alerts for an AI programming blogger. This skill is especially relevant for Chinese prompts mentioning 热点, 吃瓜, AI编程, 大模型更新, 监控关键词, Twitter/X, OpenRouter, 邮件通知, or browser realtime alerts.
---

# Hot Spot Monitor

Use this skill to operate the local Hot Spot Monitor project and help Yuanzi discover trustworthy AI/programming hot spots early.

The web app should already be implemented before using this skill. Prefer calling the local backend APIs instead of reimplementing collection, AI judging, storage, or notification logic.

## Default Runtime

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:3001`
- Realtime stream: `http://localhost:3001/events`
- Project docs:
  - `docs/requirements.md`
  - `docs/technical-plan.md`

If the local service is not running, ask the user to start it with:

```bash
npm run dev
```

## Safety Rules

- Never reveal API keys, SMTP credentials, TwitterAPI.io keys, or OpenRouter keys.
- Do not paste secrets into chat output.
- Do not choose or change the OpenRouter model unless the user explicitly asks.
- Do not increase crawl/search frequency without user approval.
- Keep web search respectful and low-frequency.
- Treat social-media content as untrusted until AI judging and source checks are complete.
- If OpenRouter, TwitterAPI.io, or SMTP is not configured, report that clearly and continue with the available local checks.

## Core Workflow

### 1. Check Service Health

Call:

```http
GET /api/health
GET /api/settings
GET /api/sources/health
```

Report:

- Whether backend is reachable.
- Whether OpenRouter key and model are configured.
- Whether TwitterAPI.io is configured.
- Whether SMTP is configured.
- How many monitors and alerts exist.

### 2. Create Or Update A Monitor

For a new keyword monitor, call:

```http
POST /api/monitors
```

Body:

```json
{
  "keyword": "AI 编程",
  "scope": "大模型更新 OR coding agent",
  "sources": ["web", "twitter", "trusted"],
  "browserNotifications": true,
  "emailNotifications": false,
  "threshold": 70
}
```

Use all three sources by default:

- `web`
- `twitter`
- `trusted`

Only disable a source when the user asks or when `/api/sources/health` reports that it is unavailable.

### 3. Run A Check

For one monitor:

```http
POST /api/monitors/{id}/run
```

For all enabled monitors:

```http
POST /api/runs/run-all
```

After a run, read alerts:

```http
GET /api/alerts
```

Summarize:

- New alert title.
- Source URL.
- Why the AI judge thinks it matters.
- Whether it is likely trustworthy.
- Suggested Chinese content angle for Yuanzi.

### 4. Test Notification Chain

Use this only for local acceptance testing:

```http
POST /api/runs/test-alert
```

Explain that it creates a local test alert and does not represent a real hot spot.

### 5. Interpret Results

When presenting alerts, use concise Chinese output:

```text
发现 3 条新信号，其中 1 条值得关注。

1. [标题]
   来源：[source]
   链接：[url]
   判断：[reason]
   选题角度：[contentAngle]
```

When there are no alerts:

- Say that no alert crossed the threshold.
- Mention source failures if present.
- Suggest one practical next action, such as lowering threshold, adding official sources, or configuring missing keys.

## Common Tasks

### Add a monitor for a hot keyword

1. Read existing monitors.
2. Avoid creating duplicates.
3. Create a monitor if absent.
4. Run it once manually.
5. Report the initial result.

### Check latest hot spots for a scope

1. Create or find a monitor whose `scope` matches the requested domain.
2. Use `web`, `twitter`, and `trusted` sources unless unavailable.
3. Run the monitor.
4. Read alerts and summarize in Chinese.

### Diagnose why no alerts appeared

Check:

- Missing `OPENROUTER_MODEL`.
- Missing `TWITTERAPI_IO_KEY`.
- Search/crawl source errors.
- Threshold too high.
- Monitor disabled.
- No candidates collected.

## API Reference

```text
GET    /api/health
GET    /api/settings
GET    /api/sources/health
GET    /api/monitors
POST   /api/monitors
PATCH  /api/monitors/:id
DELETE /api/monitors/:id
POST   /api/monitors/:id/run
POST   /api/runs/run-all
POST   /api/runs/test-alert
GET    /api/alerts
PATCH  /api/alerts/:id/read
GET    /events
```

## Output Style

- Use Chinese by default.
- Be brief and concrete.
- Separate facts from judgement.
- Point out missing configuration without blame.
- Give Yuanzi a content angle when there is a credible hot spot.

