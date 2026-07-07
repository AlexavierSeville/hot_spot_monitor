import { createHash } from "node:crypto";

export function normalizeUrl(url: string) {
  try {
    const parsed = new URL(url);
    parsed.hash = "";
    for (const key of [...parsed.searchParams.keys()]) {
      if (key.startsWith("utm_") || key === "ref" || key === "source") {
        parsed.searchParams.delete(key);
      }
    }
    return parsed.toString().replace(/\/$/, "");
  } catch {
    return url.trim().toLowerCase();
  }
}

export function createDedupeKey(input: {
  sourceType: string;
  url?: string;
  externalId?: string;
  title?: string;
  content?: string;
}) {
  const base = [
    input.sourceType,
    input.externalId || "",
    input.url ? normalizeUrl(input.url) : "",
    input.title || "",
    (input.content || "").slice(0, 280)
  ].join("|");

  return createHash("sha256").update(base).digest("hex");
}

