# Acceptance Checklist

## Start The App

```bash
npm install
npm run dev
```

Open:

- Web app: http://localhost:5173
- Backend health: http://localhost:3001/api/health

## Current Verification

- Requirements document created: `docs/requirements.md`
- Technical plan created with MCP-researched API details: `docs/technical-plan.md`
- React + Vite + Tailwind frontend implemented.
- Express + SQLite backend implemented.
- Monitor CRUD API implemented.
- Manual monitor run API implemented.
- Multi-source collectors implemented:
  - Web search/crawl source
  - TwitterAPI.io source
  - Trusted RSS/feed source
- OpenRouter integration implemented with configurable model.
- Browser realtime push implemented through SSE.
- Browser Notification API integration implemented.
- SMTP email delivery implementation added.
- Local test-alert endpoint added for notification-chain acceptance.
- Agent Skill created: `agent-skills/hot-spot-monitor/SKILL.md`
- Skill structure validated by `quick_validate.py`.

## Commands Already Verified

```bash
npm run typecheck
npm run test
npm audit --omit=dev
```

Results:

- TypeScript typecheck: passed.
- Backend tests: passed.
- Runtime dependency audit: 0 vulnerabilities.

Production build was previously verified successfully. After the latest test-alert UI addition, `npm run build` could not be re-run inside this session because the local approval proxy rejected the required esbuild subprocess escalation. The latest code still passed typecheck, tests, and live runtime checks.

## Runtime Checks Already Performed

- `GET /api/health` returns OK.
- `GET /api/settings` returns configuration status.
- `POST /api/monitors` creates a monitor.
- `POST /api/monitors/:id/run` completes without crashing when external services are missing.
- `POST /api/runs/test-alert` creates a local test alert.
- `GET /api/alerts` returns the test alert.
- Browser page renders at desktop width without horizontal overflow.
- Browser page renders at 375px mobile width without horizontal overflow.

## Configuration Still Needed

The local `.env` contains the OpenRouter API key provided by the user. The default OpenRouter model is `deepseek/deepseek-v4-flash`.

For GitHub:

- Keep `.env` local only.
- Commit `.env.example`.
- The model can be changed in the web UI from `OpenRouter 模型`.
- Allowed models: `deepseek/deepseek-v4-flash`, `anthropic/claude-opus-4.8`, `deepseek/deepseek-v4-pro`, `z-ai/glm-5.2`.

Fill these when ready:

```env
OPENROUTER_MODEL=deepseek/deepseek-v4-flash
TWITTERAPI_IO_KEY=
SMTP_HOST=
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=
SMTP_PASS=
MAIL_FROM=
MAIL_TO=
```

## User Acceptance Steps

1. Start the app with `npm run dev`.
2. Open http://localhost:5173.
3. Create or review a monitor.
4. Click `运行` to manually check a monitor.
5. Click `测试推送` to verify the alert stream.
6. If browser permission is not denied, grant notification permission and repeat `测试推送`.
7. Configure SMTP and use a real monitor run to verify email delivery.
8. Configure `TWITTERAPI_IO_KEY` to enable X/Twitter collection.
9. Use the web UI model selector to switch OpenRouter models when needed.
