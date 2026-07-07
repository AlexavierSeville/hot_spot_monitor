import { Router } from "express";
import { alertRepository } from "../db/repositories.js";

const router = Router();

router.get("/", (req, res) => {
  const limit = Number(req.query.limit || 100);
  res.json({ alerts: alertRepository.listDetailed(Math.min(200, Math.max(1, limit))) });
});

router.patch("/:id/read", (req, res) => {
  const ok = alertRepository.markRead(req.params.id);
  if (!ok) return res.status(404).json({ error: "Alert not found" });
  res.json({ ok: true });
});

export default router;
