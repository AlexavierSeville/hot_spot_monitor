import { env } from "../config/env.js";
import type { Monitor, SourceRunResult } from "../types.js";

type TwitterApiTweet = {
  id: string;
  url: string;
  text: string;
  createdAt?: string;
  retweetCount?: number;
  replyCount?: number;
  likeCount?: number;
  quoteCount?: number;
  viewCount?: number;
  author?: {
    userName?: string;
    name?: string;
    followers?: number;
    isBlueVerified?: boolean;
    verifiedType?: string;
  };
};

export async function collectTwitterCandidates(monitor: Monitor): Promise<SourceRunResult> {
  if (!env.TWITTERAPI_IO_KEY) {
    return {
      sourceType: "twitter",
      sourceName: "TwitterAPI.io",
      candidates: [],
      error: "TWITTERAPI_IO_KEY is not configured"
    };
  }

  const queryParts = [monitor.keyword, monitor.scope].filter(Boolean);
  const query = queryParts.join(" ");
  const url = new URL("https://api.twitterapi.io/twitter/tweet/advanced_search");
  url.searchParams.set("query", query);
  url.searchParams.set("queryType", "Latest");

  const response = await fetch(url, {
    headers: {
      "X-API-Key": env.TWITTERAPI_IO_KEY,
      Accept: "application/json"
    }
  });

  if (!response.ok) {
    return {
      sourceType: "twitter",
      sourceName: "TwitterAPI.io",
      candidates: [],
      error: `TwitterAPI.io returned ${response.status}`
    };
  }

  const data = (await response.json()) as { tweets?: TwitterApiTweet[] };

  return {
    sourceType: "twitter",
    sourceName: "TwitterAPI.io",
    candidates: (data.tweets || []).slice(0, 10).map((tweet) => ({
      sourceType: "twitter",
      sourceName: "TwitterAPI.io",
      externalId: tweet.id,
      url: tweet.url,
      title: tweet.text.slice(0, 110),
      content: tweet.text,
      author: tweet.author?.userName || tweet.author?.name,
      publishedAt: tweet.createdAt,
      metrics: {
        retweetCount: tweet.retweetCount || 0,
        replyCount: tweet.replyCount || 0,
        likeCount: tweet.likeCount || 0,
        quoteCount: tweet.quoteCount || 0,
        viewCount: tweet.viewCount || 0,
        followers: tweet.author?.followers || 0,
        verified: Boolean(tweet.author?.isBlueVerified || tweet.author?.verifiedType)
      }
    }))
  };
}

