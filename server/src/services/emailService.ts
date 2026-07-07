import nodemailer from "nodemailer";
import type { Alert } from "../types.js";
import { getEmailSettings, isEmailConfigured } from "./emailSettings.js";

export const emailService = {
  isConfigured: isEmailConfigured,

  async sendAlert(alert: Alert) {
    const settings = getEmailSettings();
    if (!isEmailConfigured()) {
      return { sent: false, error: "SMTP is not configured" };
    }

    const transporter = nodemailer.createTransport({
      host: settings.smtpHost,
      port: settings.smtpPort,
      secure: settings.smtpSecure,
      auth: settings.smtpUser && settings.smtpPass ? { user: settings.smtpUser, pass: settings.smtpPass } : undefined
    });

    await transporter.sendMail({
      from: settings.mailFrom,
      to: settings.mailTo,
      subject: `[热点提醒] ${alert.title}`,
      text: `${alert.summary}\n\n${alert.url}`,
      html: `
        <h2>${alert.title}</h2>
        <p>${alert.summary}</p>
        <p><a href="${alert.url}">${alert.url}</a></p>
      `
    });

    return { sent: true };
  },

  async verify() {
    const settings = getEmailSettings();
    if (!isEmailConfigured()) {
      return { ok: false, error: "SMTP is not configured" };
    }

    const transporter = nodemailer.createTransport({
      host: settings.smtpHost,
      port: settings.smtpPort,
      secure: settings.smtpSecure,
      auth: settings.smtpUser && settings.smtpPass ? { user: settings.smtpUser, pass: settings.smtpPass } : undefined
    });

    await transporter.verify();
    return { ok: true };
  }
};
