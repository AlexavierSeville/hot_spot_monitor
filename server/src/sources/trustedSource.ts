import Parser from "rss-parser";
import type { Monitor, SourceRunResult } from "../types.js";

const parser = new Parser();

const trustedFeeds = [
  { name: "GitHub Blog", url: "https://github.blog/feed/" },
  { name: "Hugging Face Blog", url: "https://huggingface.co/blog/feed.xml" },
  { name: "Vercel Blog", url: "https://vercel.com/blog/rss.xml" },
  { name: "OpenAI News", url: "https://openai.com/news/rss.xml" },
  { name: "Anthropic News", url: "https://www.anthropic.com/news/rss.xml" }
];

async function fetchFeed(url: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "HotSpotMonitor/0.1 (+local development; respectful low-frequency crawler)",
        Accept: "application/rss+xml, application/xml, text/xml"
      }
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const xml = await response.text();
    return parser.parseString(xml);
  } finally {
    clearTimeout(timeout);
  }
}

function includesMonitorText(text: string, monitor: Monitor) {
  const haystack = text.toLowerCase();
  return [monitor.keyword, monitor.scope]
    .filter(Boolean)
    .some((value) => haystack.includes(value.toLowerCase()));
}

export async function collectTrustedCandidates(monitor: Monitor): Promise<SourceRunResult> {
  const candidates: SourceRunResult["candidates"] = [];
  const errors: string[] = [];

  await Promise.all(
    trustedFeeds.map(async (feed) => {
      try {
        const parsed = await fetchFeed(feed.url);
        for (const item of parsed.items.slice(0, 8)) {
          const title = item.title || "";
          const content = item.contentSnippet || item.content || title;
          if (!includesMonitorText(`${title}\n${content}`, monitor)) continue;

          candidates.push({
            sourceType: "trusted",
            sourceName: feed.name,
            externalId: item.guid || item.link,
            url: item.link || feed.url,
            title,
            content,
            author: item.creator || item.author,
            publishedAt: item.isoDate || item.pubDate,
            metrics: {}
          });
        }
      } catch (error) {
        errors.push(`${feed.name}: ${error instanceof Error ? error.message : String(error)}`);
      }
    })
  );

  return {
    sourceType: "trusted",
    sourceName: "Trusted feeds",
    candidates: candidates.slice(0, 20),
    error: errors.length ? errors.join("; ") : undefined
  };
}
