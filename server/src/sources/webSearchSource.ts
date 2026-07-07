import * as cheerio from "cheerio";
import { env } from "../config/env.js";
import type { Monitor, SourceRunResult } from "../types.js";

let lastRequestAt = 0;

async function waitForRateLimit() {
  const intervalMs = env.WEB_SEARCH_MIN_INTERVAL_SECONDS * 1000;
  const elapsed = Date.now() - lastRequestAt;
  if (elapsed < intervalMs) {
    await new Promise((resolve) => setTimeout(resolve, intervalMs - elapsed));
  }
  lastRequestAt = Date.now();
}

export async function collectWebSearchCandidates(monitor: Monitor): Promise<SourceRunResult> {
  await waitForRateLimit();

  const query = [monitor.keyword, monitor.scope, "latest"].filter(Boolean).join(" ");
  const url = new URL("https://duckduckgo.com/html/");
  url.searchParams.set("q", query);

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "HotSpotMonitor/0.1 (+local development; respectful low-frequency crawler)",
        Accept: "text/html"
      }
    });
    clearTimeout(timeout);

    if (!response.ok) {
      return {
        sourceType: "web",
        sourceName: "DuckDuckGo HTML",
        candidates: [],
        error: `Web search returned ${response.status}`
      };
    }

    const html = await response.text();
    const $ = cheerio.load(html);
    const candidates = $(".result")
      .slice(0, 8)
      .map((_, element) => {
        const titleNode = $(element).find(".result__title a");
        const title = titleNode.text().replace(/\s+/g, " ").trim();
        const resultUrl = titleNode.attr("href") || "";
        const snippet = $(element).find(".result__snippet").text().replace(/\s+/g, " ").trim();

        if (!title || !resultUrl) return undefined;

        return {
          sourceType: "web" as const,
          sourceName: "DuckDuckGo HTML",
          url: resultUrl,
          title,
          content: snippet || title,
          metrics: {}
        };
      })
      .get()
      .filter(Boolean);

    return {
      sourceType: "web",
      sourceName: "DuckDuckGo HTML",
      candidates
    };
  } catch (error) {
    return {
      sourceType: "web",
      sourceName: "DuckDuckGo HTML",
      candidates: [],
      error: error instanceof Error ? error.message : String(error)
    };
  }
}

