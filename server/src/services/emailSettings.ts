import { env } from "../config/env.js";
import { db } from "../db/connection.js";
import { nowIso } from "../utils/time.js";

const EMAIL_SETTING_PREFIX = "email.";

type EmailSettingsInput = {
  smtpHost?: string;
  smtpPort?: number;
  smtpSecure?: boolean;
  smtpUser?: string;
  smtpPass?: string;
  mailFrom?: string;
  mailTo?: string;
};

export type EmailSettings = Required<Omit<EmailSettingsInput, "smtpPass">> & {
  smtpPass?: string;
};

const settingKeys = {
  smtpHost: `${EMAIL_SETTING_PREFIX}smtpHost`,
  smtpPort: `${EMAIL_SETTING_PREFIX}smtpPort`,
  smtpSecure: `${EMAIL_SETTING_PREFIX}smtpSecure`,
  smtpUser: `${EMAIL_SETTING_PREFIX}smtpUser`,
  smtpPass: `${EMAIL_SETTING_PREFIX}smtpPass`,
  mailFrom: `${EMAIL_SETTING_PREFIX}mailFrom`,
  mailTo: `${EMAIL_SETTING_PREFIX}mailTo`
} as const;

function getSetting(key: string) {
  const row = db.prepare("SELECT value FROM app_settings WHERE key = ?").get(key) as
    | { value: string }
    | undefined;
  return row?.value;
}

function setSetting(key: string, value: string) {
  db.prepare(`
    INSERT INTO app_settings (key, value, updatedAt)
    VALUES (@key, @value, @updatedAt)
    ON CONFLICT(key) DO UPDATE SET
      value = excluded.value,
      updatedAt = excluded.updatedAt
  `).run({
    key,
    value,
    updatedAt: nowIso()
  });
}

function parsePort(value: string | undefined, fallback: number) {
  const port = Number(value);
  return Number.isFinite(port) && port > 0 ? port : fallback;
}

function parseBoolean(value: string | undefined, fallback: boolean) {
  if (value === undefined) return fallback;
  return value === "true";
}

export function getEmailSettings(): EmailSettings {
  return {
    smtpHost: getSetting(settingKeys.smtpHost) || env.SMTP_HOST || "",
    smtpPort: parsePort(getSetting(settingKeys.smtpPort), env.SMTP_PORT),
    smtpSecure: parseBoolean(getSetting(settingKeys.smtpSecure), env.SMTP_SECURE),
    smtpUser: getSetting(settingKeys.smtpUser) || env.SMTP_USER || "",
    smtpPass: getSetting(settingKeys.smtpPass) || env.SMTP_PASS || "",
    mailFrom: getSetting(settingKeys.mailFrom) || env.MAIL_FROM || "",
    mailTo: getSetting(settingKeys.mailTo) || env.MAIL_TO || ""
  };
}

export function getPublicEmailSettings() {
  const settings = getEmailSettings();
  return {
    smtpHost: settings.smtpHost,
    smtpPort: settings.smtpPort,
    smtpSecure: settings.smtpSecure,
    smtpUser: settings.smtpUser,
    hasSmtpPass: Boolean(settings.smtpPass),
    mailFrom: settings.mailFrom,
    mailTo: settings.mailTo
  };
}

export function setEmailSettings(input: EmailSettingsInput) {
  if (input.smtpHost !== undefined) setSetting(settingKeys.smtpHost, input.smtpHost.trim());
  if (input.smtpPort !== undefined) setSetting(settingKeys.smtpPort, String(input.smtpPort));
  if (input.smtpSecure !== undefined) setSetting(settingKeys.smtpSecure, String(input.smtpSecure));
  if (input.smtpUser !== undefined) setSetting(settingKeys.smtpUser, input.smtpUser.trim());
  if (input.smtpPass !== undefined && input.smtpPass) setSetting(settingKeys.smtpPass, input.smtpPass);
  if (input.mailFrom !== undefined) setSetting(settingKeys.mailFrom, input.mailFrom.trim());
  if (input.mailTo !== undefined) setSetting(settingKeys.mailTo, input.mailTo.trim());

  return getPublicEmailSettings();
}

export function isEmailConfigured() {
  const settings = getEmailSettings();
  return Boolean(settings.smtpHost && settings.mailFrom && settings.mailTo);
}
