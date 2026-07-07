import { Router } from "express";
import { getPublicConfig } from "../config/env.js";

const router = Router();

router.get("/health", (_req, res) => {
  const config = getPublicConfig();
  res.json({
    sources: [
      {
        id: "web",
        name: "Web search/crawl",
        ready: true,
        note: "Low-frequency public web search and page parsing"
      },
      {
        id: "twitter",
        name: "TwitterAPI.io",
        ready: config.hasTwitterApiKey,
        note: config.hasTwitterApiKey ? "Configured" : "TWITTERAPI_IO_KEY missing"
      },
      {
        id: "trusted",
        name: "Official feeds",
        ready: true,
        note: "RSS/feed sources may vary by upstream availability"
      }
    ]
  });
});

export default router;

