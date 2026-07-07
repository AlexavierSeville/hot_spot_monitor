# Hot Spot Monitor Requirements

## Background

Yuanzi is an AI programming blogger who needs to discover AI and programming hot spots early, especially model releases, coding-agent updates, tooling launches, API changes, product drama, and other timely topics. The product should reduce manual searching and turn multiple online sources into AI-filtered, trustworthy alerts.

## Goals

1. Let the user manually create keyword monitors.
2. Detect genuinely relevant content for those keywords, including early signals from social media and web search.
3. Avoid false positives and obvious impersonation or rumor-only content through AI judgment.
4. Discover recent hot topics inside a user-defined scope such as "AI coding".
5. Notify the user quickly through browser notifications and email.
6. Provide a responsive web UI that feels distinctive and useful, not like a generic dashboard template.
7. After the web version works, package the monitoring workflow as an Agent Skill so other AI agents can perform similar monitoring and hot-spot discovery.

## Confirmed Stack

- Frontend: React + Vite + Tailwind CSS
- Backend: Node.js + Express
- Data storage: SQLite
- AI provider: OpenRouter
- Browser realtime channel: Server-Sent Events
- Browser system notification: Notification API
- Email notification: SMTP via Nodemailer
- Hotspot check interval: 1 hour

## Confirmed Source Strategy

The system must collect candidate signals from multiple source types to avoid single-source bias.

1. Web search and crawling
   - Backend requests search result pages or configured public web pages at a controlled frequency.
   - The crawler extracts title, summary, URL, source, and publish/discovery time where possible.
   - Frequency limits, timeouts, and deduplication are required.

2. Twitter/X data
   - Integrate with TwitterAPI.io.
   - Use TwitterAPI.io Advanced Search for latest keyword signals.
   - Store tweet text, URL, author, created time, and engagement counters.

3. Trusted/official sources
   - Built-in sources should include official blogs, RSS feeds, GitHub releases, and product changelogs where possible.
   - These sources act as credibility anchors during AI judging.

## Functional Requirements

### Keyword Monitoring

- The user can create, update, enable, disable, and delete keyword monitors.
- Each monitor contains:
  - Keyword or query text
  - Optional scope/category, such as "AI coding"
  - Enabled source types: web search, Twitter/X, trusted sources
  - Notification switches: browser and email
  - Minimum AI score or default alert threshold
- The system checks enabled monitors every 1 hour by default.
- The user can manually trigger a check for testing.

### Hot Topic Discovery

- The user can create a discovery scope such as "AI coding".
- The system periodically collects recent candidates from multiple sources.
- The system clusters or groups similar candidates into hot topics.
- The UI shows why something is considered hot:
  - Number of sources
  - Source diversity
  - Recency
  - Social engagement where available
  - AI explanation

### AI Judging

OpenRouter is used to classify and score candidates. Model selection is intentionally not finalized yet; the implementation must keep the model configurable.

The AI judge should return structured JSON:

- Relevance score
- Hotness score
- Credibility score
- Impersonation or fake-risk score
- Decision: notify or ignore
- Short Chinese explanation
- Suggested content angle for Yuanzi as an AI programming blogger
- Tags

### Notifications

Browser realtime:

- The backend exposes an SSE endpoint.
- The frontend listens through `EventSource`.
- When a new alert is created, the UI notification center updates immediately.
- If permission is granted, the frontend calls the browser Notification API.

Email:

- SMTP is configured through environment variables.
- When an alert is created and email is enabled, the backend sends an email.
- Email delivery failures should be stored as notification errors without breaking the monitoring run.

### Web UI

The web app should be responsive and designed as a distinctive "AI intelligence radar" for a blogger.

Expected views:

- Dashboard overview
- Keyword monitor management
- Hot topic radar/list
- Alert inbox
- Source health/configuration
- Settings for OpenRouter, TwitterAPI.io, SMTP, and notification preferences

UI quality requirements:

- Responsive at 375px, 768px, 1024px, and desktop widths.
- No horizontal scrolling on mobile.
- Clear focus states and accessible form labels.
- Icon buttons must have accessible labels.
- Loading, empty, and error states must be implemented.
- Do not use emoji as structural icons.
- Keep information density high but readable.

### Agent Skill

Agent Skill development starts only after the web version is functioning.

The skill should enable another AI agent to:

- Understand the monitoring workflow.
- Configure keywords and source scopes.
- Run or trigger hotspot checks.
- Interpret AI judging output.
- Produce alert summaries for Yuanzi.
- Respect API-key and rate-limit safety rules.

## Non-Goals For MVP

- No multi-user login system.
- No payment, team, or account management.
- No heavy queue infrastructure.
- No full Web Push with Service Worker in the first version.
- No hardcoded OpenRouter model choice yet.
- No dependence on a single search API.

## Security And Secret Handling

- API keys must live in `.env`.
- `.env` must be ignored by Git.
- Documentation and logs must not print secrets.
- The OpenRouter key already provided by the user must only be stored locally when implementation begins.
- Frontend code must never expose backend-only API keys.

## Acceptance Criteria

The web version is acceptable when:

1. The app starts locally with one command or documented commands.
2. The user can add a keyword monitor.
3. The user can manually run a check.
4. The backend collects candidates from at least two source types.
5. OpenRouter judges candidates and returns structured results.
6. Relevant alerts are stored in SQLite.
7. Browser realtime updates appear without refreshing the page.
8. Browser system notifications work after permission is granted.
9. Email notification can be tested through SMTP configuration.
10. The UI works on mobile and desktop.
11. Automated tests or smoke tests verify core backend logic.
12. The Agent Skill is created only after the web version passes the above checks.
