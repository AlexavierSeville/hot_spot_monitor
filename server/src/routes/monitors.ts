import { Router } from "express";
import { z } from "zod";
import { monitorRepository } from "../db/repositories.js";
import { monitorRunner } from "../services/monitorRunner.js";

const router = Router();

const monitorSchema = z.object({
  keyword: z.string().min(1),
  scope: z.string().optional().default(""),
  sources: z.array(z.enum(["web", "twitter", "trusted"])).min(1).default(["web", "twitter", "trusted"]),
  browserNotifications: z.boolean().optional(),
  emailNotifications: z.boolean().optional(),
  threshold: z.number().min(0).max(100).optional()
});

const monitorPatchSchema = monitorSchema.partial().extend({
  enabled: z.boolean().optional()
});

router.get("/", (_req, res) => {
  res.json({ monitors: monitorRepository.list() });
});

router.post("/", (req, res) => {
  const input = monitorSchema.parse(req.body);
  const monitor = monitorRepository.create(input);
  res.status(201).json({ monitor });
});

router.patch("/:id", (req, res) => {
  const input = monitorPatchSchema.parse(req.body);
  const monitor = monitorRepository.update(req.params.id, input);
  if (!monitor) return res.status(404).json({ error: "Monitor not found" });
  res.json({ monitor });
});

router.delete("/:id", (req, res) => {
  const deleted = monitorRepository.delete(req.params.id);
  if (!deleted) return res.status(404).json({ error: "Monitor not found" });
  res.status(204).send();
});

router.post("/:id/run", async (req, res, next) => {
  try {
    const result = await monitorRunner.runMonitorById(req.params.id);
    res.json({ result });
  } catch (error) {
    next(error);
  }
});

export default router;

