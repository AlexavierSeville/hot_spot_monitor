import { Router } from "express";
import { eventBroker } from "../services/eventBroker.js";
import { createId } from "../utils/id.js";

const router = Router();

router.get("/", (_req, res) => {
  eventBroker.connect(createId("evt"), res);
});

export default router;

