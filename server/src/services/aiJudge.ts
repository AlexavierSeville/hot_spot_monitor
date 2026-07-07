import { env } from "../config/env.js";
import type { Candidate, Judgement, Monitor } from "../types.js";
import { getOpenRouterModel } from "./modelSettings.js";

type JudgeOutput = Omit<Judgement, "id" | "candidateId" | "createdAt">;

const fallbackJudge: JudgeOutput = {
  relevanceScore: 45,
  hotnessScore: 35,
  credibilityScore: 40,
  fakeRiskScore: 50,
  shouldNotify: false,
  reason: "OpenRouter 未完整配置，已跳过真实 AI 判定。",
  contentAngle: "配置 OpenRouter 模型后可生成选题角度。",
  tags: ["needs-ai-config"],
  raw: { mode: "fallback" }
};

function clampScore(value: unknown) {
  const numberValue = Number(value);
  if (Number.isNaN(numberValue)) return 0;
  return Math.max(0, Math.min(100, Math.round(numberValue)));
}

function extractJson(text: string) {
  const trimmed = text.trim();
  if (trimmed.startsWith("{")) return JSON.parse(trimmed);
  const match = trimmed.match(/\{[\s\S]*\}/);
  if (!match) throw new Error("OpenRouter response did not contain JSON");
  return JSON.parse(match[0]);
}

export const aiJudge = {
  isConfigured() {
    return Boolean(env.OPENROUTER_API_KEY && getOpenRouterModel());
  },

  async judge(candidate: Candidate, monitor: Monitor): Promise<JudgeOutput> {
    if (!this.isConfigured()) {
      return fallbackJudge;
    }

    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
        "Content-Type": "application/json",
        "HTTP-Referer": env.OPENROUTER_SITE_URL,
        "X-OpenRouter-Title": env.OPENROUTER_APP_TITLE
      },
      body: JSON.stringify({
        model: getOpenRouterModel(),
        messages: [
          {
            role: "system",
            content:
              "你是 AI 编程博主的热点情报分析员。只返回严格 JSON，不要 Markdown。评分 0-100，识别假冒、低可信谣言和标题党。"
          },
          {
            role: "user",
            content: JSON.stringify({
              task: "判断候选内容是否值得通知博主。",
              monitor: {
                keyword: monitor.keyword,
                scope: monitor.scope,
                threshold: monitor.threshold
              },
              candidate: {
                sourceType: candidate.sourceType,
                sourceName: candidate.sourceName,
                title: candidate.title,
                content: candidate.content,
                url: candidate.url,
                author: candidate.author,
                publishedAt: candidate.publishedAt,
                metrics: candidate.metrics
              },
              requiredJson: {
                relevanceScore: "number 0-100",
                hotnessScore: "number 0-100",
                credibilityScore: "number 0-100",
                fakeRiskScore: "number 0-100",
                shouldNotify: "boolean",
                reason: "short Chinese explanation",
                contentAngle: "short Chinese content angle for Yuanzi",
                tags: ["string"]
              }
            })
          }
        ],
        temperature: 0.2
      })
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`OpenRouter request failed ${response.status}: ${body.slice(0, 300)}`);
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content;
    if (!content) throw new Error("OpenRouter response was empty");

    const parsed = extractJson(content);
    const output: JudgeOutput = {
      relevanceScore: clampScore(parsed.relevanceScore),
      hotnessScore: clampScore(parsed.hotnessScore),
      credibilityScore: clampScore(parsed.credibilityScore),
      fakeRiskScore: clampScore(parsed.fakeRiskScore),
      shouldNotify: Boolean(parsed.shouldNotify),
      reason: String(parsed.reason || ""),
      contentAngle: String(parsed.contentAngle || ""),
      tags: Array.isArray(parsed.tags) ? parsed.tags.map(String).slice(0, 8) : [],
      raw: parsed
    };

    if (
      output.relevanceScore < monitor.threshold ||
      output.credibilityScore < 50 ||
      output.fakeRiskScore > 70
    ) {
      output.shouldNotify = false;
    }

    return output;
  }
};
