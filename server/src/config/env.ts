import dotenv from "dotenv";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const configDir = dirname(fileURLToPath(import.meta.url));

dotenv.config({ path: resolve(configDir, "../../../.env") });
dotenv.config({ path: resolve(configDir, "../../.env") });

const schema = z.object({
  NODE_ENV: z.string().default("development"),
  PORT: z.coerce.number().default(3001),
  CLIENT_ORIGIN: z.string().default("http://localhost:5173"),
  DATABASE_PATH: z.string().default("./data/hot-spot-monitor.sqlite"),
  OPENROUTER_API_KEY: z.string().optional(),
  OPENROUTER_MODEL: z.string().optional(),
  OPENROUTER_SITE_URL: z.string().default("http://localhost:5173"),
  OPENROUTER_APP_TITLE: z.string().default("Hot Spot Monitor"),
  TWITTERAPI_IO_KEY: z.string().optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_SECURE: z
    .string()
    .default("false")
    .transform((value) => value === "true"),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  MAIL_FROM: z.string().optional(),
  MAIL_TO: z.string().optional(),
  CHECK_INTERVAL_MINUTES: z.coerce.number().default(60),
  WEB_SEARCH_MIN_INTERVAL_SECONDS: z.coerce.number().default(30)
});

export const env = schema.parse(process.env);

export function getPublicConfig() {
  return {
    hasOpenRouterKey: Boolean(env.OPENROUTER_API_KEY),
    hasOpenRouterModel: Boolean(env.OPENROUTER_MODEL),
    hasTwitterApiKey: Boolean(env.TWITTERAPI_IO_KEY),
    hasSmtp: Boolean(env.SMTP_HOST && env.MAIL_FROM && env.MAIL_TO),
    checkIntervalMinutes: env.CHECK_INTERVAL_MINUTES
  };
}
