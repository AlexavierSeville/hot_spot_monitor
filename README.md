# Hot Spot Monitor

AI programming hot-spot monitor for Yuanzi.

The project is documented in:

- [docs/requirements.md](docs/requirements.md)
- [docs/technical-plan.md](docs/technical-plan.md)

## Development

```bash
npm install
npm run dev
```

Copy `.env.example` to `.env` and fill local secrets before using real OpenRouter, TwitterAPI.io, or SMTP integrations.

## Environment Files

- Local secrets live in `.env` at the project root: `E:\yuan_code\vibe_coding\hot_spot_monitor\.env`
- `.env` is listed in `.gitignore` and should not be committed to GitHub.
- Commit `.env.example` so GitHub users know which variables are required.
- The OpenRouter model can be switched in the web UI under `OpenRouter 模型`; it is stored in SQLite and overrides `OPENROUTER_MODEL` from `.env`.
- Allowed OpenRouter models: `deepseek/deepseek-v4-flash` (default), `anthropic/claude-opus-4.8`, `deepseek/deepseek-v4-pro`, `z-ai/glm-5.2`.
