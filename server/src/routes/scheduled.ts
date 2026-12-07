import { Router } from "express";
import { config } from "../config";
import { processScheduledMessages } from "../services/scheduled-messages.service";

const router = Router();

router.post("/process", async (req, res) => {
  const supplied = String(req.headers["x-cron-secret"] ?? req.headers.authorization?.replace(/^Bearer\s+/i, "") ?? "");
  if (!config.cronSecret || supplied !== config.cronSecret) {
    res.status(401).json({ success: false, error: "Invalid cron credential" });
    return;
  }
  res.json({ success: true, data: await processScheduledMessages() });
});

export default router;
