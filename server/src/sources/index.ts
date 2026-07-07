import type { Monitor, SourceRunResult } from "../types.js";
import { collectTrustedCandidates } from "./trustedSource.js";
import { collectTwitterCandidates } from "./twitterApiSource.js";
import { collectWebSearchCandidates } from "./webSearchSource.js";

export async function collectCandidates(monitor: Monitor): Promise<SourceRunResult[]> {
  const collectors = [];

  if (monitor.sources.includes("twitter")) collectors.push(collectTwitterCandidates(monitor));
  if (monitor.sources.includes("web")) collectors.push(collectWebSearchCandidates(monitor));
  if (monitor.sources.includes("trusted")) collectors.push(collectTrustedCandidates(monitor));

  return Promise.all(collectors);
}

