import { env } from "../config/env.js";
import { db } from "../db/connection.js";
import { nowIso } from "../utils/time.js";

const OPENROUTER_MODEL_KEY = "openrouter.model";

export const OPENROUTER_MODEL_IDS = [
  "deepseek/deepseek-v4-flash",
  "anthropic/claude-opus-4.8",
  "deepseek/deepseek-v4-pro",
  "z-ai/glm-5.2"
] as const;

export const DEFAULT_OPENROUTER_MODEL = OPENROUTER_MODEL_IDS[0];

export const OPENROUTER_MODEL_OPTIONS = [
  { id: "deepseek/deepseek-v4-flash", label: "DeepSeek V4 Flash (default)" },
  { id: "anthropic/claude-opus-4.8", label: "Claude Opus 4.8" },
  { id: "deepseek/deepseek-v4-pro", label: "DeepSeek V4 Pro" },
  { id: "z-ai/glm-5.2", label: "GLM 5.2" }
] as const;

export type OpenRouterModel = (typeof OPENROUTER_MODEL_IDS)[number];

export function isOpenRouterModel(value: string): value is OpenRouterModel {
  return (OPENROUTER_MODEL_IDS as readonly string[]).includes(value);
}

function resolveOpenRouterModel(value: string | undefined) {
  const normalized = value?.trim() || "";
  return isOpenRouterModel(normalized) ? normalized : DEFAULT_OPENROUTER_MODEL;
}

export function getOpenRouterModel() {
  const row = db
    .prepare("SELECT value FROM app_settings WHERE key = ?")
    .get(OPENROUTER_MODEL_KEY) as { value: string } | undefined;

  return resolveOpenRouterModel(row?.value || env.OPENROUTER_MODEL);
}

export function setOpenRouterModel(model: string) {
  const normalized = model.trim();

  if (!isOpenRouterModel(normalized)) {
    throw new Error(`Unsupported OpenRouter model: ${normalized}`);
  }

  db.prepare(`
    INSERT INTO app_settings (key, value, updatedAt)
    VALUES (@key, @value, @updatedAt)
    ON CONFLICT(key) DO UPDATE SET
      value = excluded.value,
      updatedAt = excluded.updatedAt
  `).run({
    key: OPENROUTER_MODEL_KEY,
    value: normalized,
    updatedAt: nowIso()
  });

  return normalized;
}
