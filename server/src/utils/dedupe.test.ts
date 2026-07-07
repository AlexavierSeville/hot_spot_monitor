import { describe, expect, it } from "vitest";
import { createDedupeKey, normalizeUrl } from "./dedupe.js";

describe("dedupe utilities", () => {
  it("removes common tracking params from urls", () => {
    expect(normalizeUrl("https://example.com/a?utm_source=x&ref=y&id=1#top")).toBe(
      "https://example.com/a?id=1"
    );
  });

  it("creates stable keys for equivalent urls", () => {
    const first = createDedupeKey({
      sourceType: "web",
      url: "https://example.com/a?utm_campaign=x",
      title: "Launch"
    });
    const second = createDedupeKey({
      sourceType: "web",
      url: "https://example.com/a",
      title: "Launch"
    });

    expect(first).toBe(second);
  });
});

