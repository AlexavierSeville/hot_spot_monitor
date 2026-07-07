import { Router } from "express";
import { getPublicConfig } from "../config/env.js";
import { emailService } from "../services/emailService.js";
import { getPublicEmailSettings, setEmailSettings } from "../services/emailSettings.js";
import { aiJudge } from "../services/aiJudge.js";
import { eventBroker } from "../services/eventBroker.js";
import {
  DEFAULT_OPENROUTER_MODEL,
  OPENROUTER_MODEL_IDS,
  OPENROUTER_MODEL_OPTIONS,
  getOpenRouterModel,
  setOpenRouterModel
} from "../services/modelSettings.js";
import { z } from "zod";

const router = Router();

router.get("/", (_req, res) => {
  const openRouterModel = getOpenRouterModel();
  res.json({
    config: {
      ...getPublicConfig(),
      hasOpenRouterModel: Boolean(openRouterModel),
      hasSmtp: emailService.isConfigured()
    },
    services: {
      openRouterReady: aiJudge.isConfigured(),
      emailReady: emailService.isConfigured(),
      sseClients: eventBroker.count(),
      openRouterModel,
      defaultOpenRouterModel: DEFAULT_OPENROUTER_MODEL,
      openRouterModels: OPENROUTER_MODEL_OPTIONS,
      emailSettings: getPublicEmailSettings()
    }
  });
});

router.patch("/openrouter-model", (req, res) => {
  const input = z
    .object({
      model: z.enum(OPENROUTER_MODEL_IDS)
    })
    .parse(req.body);

  const model = setOpenRouterModel(input.model);
  res.json({
    model,
    openRouterReady: aiJudge.isConfigured()
  });
});

router.patch("/email", (req, res) => {
  const input = z
    .object({
      smtpHost: z.string().max(240).optional(),
      smtpPort: z.coerce.number().int().min(1).max(65535).optional(),
      smtpSecure: z.boolean().optional(),
      smtpUser: z.string().max(240).optional(),
      smtpPass: z.string().max(1000).optional(),
      mailFrom: z.string().max(240).optional(),
      mailTo: z.string().max(1000).optional()
    })
    .parse(req.body);

  const emailSettings = setEmailSettings(input);
  res.json({
    emailSettings,
    emailReady: emailService.isConfigured()
  });
});

router.post("/test-email", async (_req, res, next) => {
  try {
    const result = await emailService.verify();
    res.json(result);
  } catch (error) {
    next(error);
  }
});

export default router;
