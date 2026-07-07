import { Router } from "express";
import {
  alertRepository,
  candidateRepository,
  judgementRepository,
  monitorRepository
} from "../db/repositories.js";
import { notificationService } from "../services/notificationService.js";
import { scheduler } from "../services/scheduler.js";
import { createDedupeKey } from "../utils/dedupe.js";
import { createId } from "../utils/id.js";
import { nowIso } from "../utils/time.js";

const router = Router();

router.post("/run-all", async (_req, res, next) => {
  try {
    const result = await scheduler.run("manual");
    res.json(result);
  } catch (error) {
    next(error);
  }
});

router.post("/test-alert", async (req, res, next) => {
  try {
    const monitors = monitorRepository.list();
    const monitor = req.body?.monitorId
      ? monitorRepository.get(String(req.body.monitorId))
      : monitors[0];

    if (!monitor) return res.status(400).json({ error: "Create a monitor before sending a test alert" });

    const timestamp = nowIso();
    const candidate = {
      id: createId("can"),
      monitorId: monitor.id,
      sourceType: "trusted" as const,
      sourceName: "Local test signal",
      externalId: `test-${timestamp}`,
      url: "http://localhost:5173",
      title: `测试推送：${monitor.keyword}`,
      content: "这是一条本地测试告警，用于验证 SSE、通知中心和浏览器 Notification API 链路。",
      discoveredAt: timestamp,
      metrics: { test: true },
      dedupeKey: createDedupeKey({
        sourceType: "trusted",
        externalId: `test-${timestamp}`,
        title: `测试推送：${monitor.keyword}`
      })
    };

    candidateRepository.insert(candidate);
    const judgement = judgementRepository.create({
      candidateId: candidate.id,
      relevanceScore: 100,
      hotnessScore: 100,
      credibilityScore: 100,
      fakeRiskScore: 0,
      shouldNotify: true,
      reason: "本地测试告警已触发，实时推送链路可用。",
      contentAngle: "用于验收通知链路。",
      tags: ["test-alert"],
      raw: { mode: "local-test" }
    });

    const alert = alertRepository.create({
      monitorId: monitor.id,
      candidateId: candidate.id,
      judgementId: judgement.id,
      title: candidate.title,
      summary: judgement.reason,
      url: candidate.url
    });

    if (!alert) return res.status(409).json({ error: "Test alert already exists" });

    await notificationService.dispatch(alert, monitor);
    res.status(201).json({ alert });
  } catch (error) {
    next(error);
  }
});

export default router;
