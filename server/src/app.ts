import cors from "cors";
import express from "express";
import { ZodError } from "zod";
import { env } from "./config/env.js";
import { alertRepository, monitorRepository } from "./db/repositories.js";
import alertsRouter from "./routes/alerts.js";
import eventsRouter from "./routes/events.js";
import monitorsRouter from "./routes/monitors.js";
import runsRouter from "./routes/runs.js";
import settingsRouter from "./routes/settings.js";
import sourcesRouter from "./routes/sources.js";

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: env.CLIENT_ORIGIN
    })
  );
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      monitors: monitorRepository.list().length,
      alerts: alertRepository.stats()
    });
  });

  app.use("/api/monitors", monitorsRouter);
  app.use("/api/alerts", alertsRouter);
  app.use("/api/settings", settingsRouter);
  app.use("/api/sources", sourcesRouter);
  app.use("/api/runs", runsRouter);
  app.use("/events", eventsRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (error instanceof ZodError) {
      return res.status(400).json({ error: "Validation failed", details: error.issues });
    }

    const message = error instanceof Error ? error.message : String(error);
    console.error(message);
    return res.status(500).json({ error: message });
  });

  return app;
}

