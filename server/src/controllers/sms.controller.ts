/**
 * SMS Controller — Next SMS (messaging-service.co.tz)
 *
 * Handles standalone SMS endpoints used by the admin panel:
 *   GET  /sms/status  — check if credentials are configured
 *   POST /sms/send    — send a single SMS to one number
 *   POST /sms/bulk    — send to many numbers
 *   POST /sms/test    — send a fixed test message to verify credentials
 *
 * Bulk guest messaging goes through messages.controller.ts / messages.service.ts.
 */

import { Request, Response } from "express";
import {
  sendSMS,
  sendBulkSMS,
  testWhatsAppTemplate,
  getSMSBalance,
  normalizePhone,
  isNextSmsConfigured,
  isNextSmsWhatsAppConfigured,
} from "../lib/nextsms";
import { config } from "../config";
import { prisma } from "../lib/prisma";

// ── GET /sms/status ───────────────────────────────────────────────────────────
/**
 * Returns configuration status — no credentials are exposed.
 * The admin panel uses this to show whether SMS is ready.
 */
export async function getStatus(_req: Request, res: Response): Promise<void> {
  const configuredSenderIds = [
    "Entroncards",
    ...config.nextsms.senderIds,
  ].filter((senderId, index, all) =>
    senderId && all.indexOf(senderId) === index
  );
  res.json({
    success: true,
    data: {
      provider:     "Next SMS",
      baseUrl:      "https://messaging-service.co.tz",
      configured:   isNextSmsConfigured(),
      apiTokenSet:  !!config.nextsms.apiToken,
      senderId:     "Entroncards",
      senderIds:    configuredSenderIds,
      whatsappConfigured: isNextSmsWhatsAppConfigured(),
      whatsappAccount: config.nextsms.whatsappAccount,
      whatsappAccounts: config.nextsms.whatsappAccounts,
      whatsappTemplate: config.nextsms.whatsappTemplate,
      whatsappTemplates: config.nextsms.whatsappTemplates,
      whatsappMessageParameter: config.nextsms.whatsappMessageParameter,
      whatsappHeaderImage: config.nextsms.whatsappHeaderImage,
      whatsappTemplateBody: config.nextsms.whatsappTemplateBody,
      whatsappTemplateButtons: config.nextsms.whatsappTemplateButtons,
      whatsappTemplateOptions: config.nextsms.whatsappTemplateOptions,
    },
  });
}

// ── POST /sms/send ────────────────────────────────────────────────────────────
/**
 * Send a single SMS to one recipient.
 * Body: { phone: string, message: string }
 */
export async function sendSingle(req: Request, res: Response): Promise<void> {
  const { phone, message, senderId } = req.body as { phone?: string; message?: string; senderId?: string };

  if (!phone || typeof phone !== "string" || !phone.trim()) {
    res.status(400).json({ success: false, error: "phone is required" });
    return;
  }
  if (!message || typeof message !== "string" || !message.trim()) {
    res.status(400).json({ success: false, error: "message is required" });
    return;
  }
  if (message.length > 1600) {
    res.status(400).json({ success: false, error: "message too long (max 1600 chars)" });
    return;
  }

  const normalized = normalizePhone(phone.trim());
  if (normalized.length < 10) {
    res.status(400).json({ success: false, error: "invalid phone number format" });
    return;
  }

  try {
    const result = await sendSMS(phone.trim(), message.trim(), senderId);

    if (result.status === "FAILED") {
      res.status(502).json({
        success: false,
        error: "SMS delivery failed",
        detail: result.error,
        to: result.dest,
      });
      return;
    }

    res.json({
      success: true,
      data: {
        to:        result.dest,
        messageId: result.messageId,
        status:    result.status,
        simulated: result.status === "SIMULATED",
      },
    });
  } catch (err) {
    console.error("[SMS] Unexpected error in sendSingle:", err);
    res.status(500).json({ success: false, error: "Internal server error" });
  }
}

// ── POST /sms/bulk ────────────────────────────────────────────────────────────
/**
 * Send the same message to multiple recipients.
 * Body: { recipients: string[], message: string }
 */
export async function sendBulk(req: Request, res: Response): Promise<void> {
  const { recipients, message, senderId } = req.body as {
    recipients?: string[];
    message?: string;
    senderId?: string;
  };

  if (!Array.isArray(recipients) || recipients.length === 0) {
    res.status(400).json({ success: false, error: "recipients must be a non-empty array of phone numbers" });
    return;
  }
  if (!message || typeof message !== "string" || !message.trim()) {
    res.status(400).json({ success: false, error: "message is required" });
    return;
  }
  if (recipients.length > 1000) {
    res.status(400).json({ success: false, error: "max 1000 recipients per request" });
    return;
  }

  try {
    const result = await sendBulkSMS(
      recipients.map((p) => ({ to: p, text: message.trim() })),
      undefined,
      senderId
    );

    res.json({
      success: true,
      data: {
        sent:      result.sent,
        failed:    result.failed,
        total:     recipients.length,
        results:   result.results,
        simulated: !isNextSmsConfigured(),
      },
    });
  } catch (err) {
    console.error("[SMS] Unexpected error in sendBulk:", err);
    res.status(500).json({ success: false, error: "Internal server error" });
  }
}

// ── POST /sms/test ────────────────────────────────────────────────────────────
/**
 * Admin test endpoint — sends a fixed message to verify credentials.
 * Body: { phone: string }
 */
export async function testSMS(req: Request, res: Response): Promise<void> {
  const { phone, senderId } = req.body as { phone?: string; senderId?: string };

  if (!phone || typeof phone !== "string" || !phone.trim()) {
    res.status(400).json({ success: false, error: "phone is required" });
    return;
  }

  const normalized = normalizePhone(phone.trim());
  if (normalized.length < 10) {
    res.status(400).json({ success: false, error: "invalid phone number" });
    return;
  }

  const testMessage =
    `[Entron] SMS test successful! ` +
    `Sender: Entroncards | ` +
    new Date().toLocaleTimeString("en-GB");

  try {
    const result = await sendSMS(phone.trim(), testMessage, senderId);

    if (result.status === "FAILED") {
      res.status(502).json({
        success: false,
        error:  "Test SMS failed",
        detail: result.error,
        hint:   !isNextSmsConfigured()
          ? "NEXTSMS_API_TOKEN is not set in .env"
          : undefined,
      });
      return;
    }

    res.json({
      success: true,
      data: {
        to:        result.dest,
        messageId: result.messageId,
        status:    result.status,
        simulated: result.status === "SIMULATED",
        message:   testMessage,
      },
    });
  } catch (err) {
    console.error("[SMS] Unexpected error in testSMS:", err);
    res.status(500).json({ success: false, error: "Internal server error" });
  }
}

// ── GET /sms/balance ──────────────────────────────────────────────────────────
/**
 * Returns the current SMS credit balance from Next SMS.
 */
export async function getBalance(_req: Request, res: Response): Promise<void> {
  try {
    const data = await getSMSBalance();
    res.json({ success: true, data });
  } catch (err) {
    console.error("[SMS] Balance check error:", err);
    res.status(500).json({ success: false, error: "Could not fetch balance" });
  }
}

function swahiliPeriod(value: Date): "Asubuhi" | "Mchana" | "Jioni" | "Usiku" {
  const hour = value.getHours();
  if (hour >= 5 && hour < 12) return "Asubuhi";
  if (hour >= 12 && hour < 16) return "Mchana";
  if (hour >= 16 && hour < 20) return "Jioni";
  return "Usiku";
}

export async function testWhatsApp(req: Request, res: Response): Promise<void> {
  const { phone, personalisation, account, template, parameter, imageUrl, includeImageHeader, eventId, guestId, eventTimePeriod, endingTimePeriod } = req.body as {
    phone?: string;
    personalisation?: string;
    account?: string;
    template?: string;
    parameter?: string;
    imageUrl?: string;
    includeImageHeader?: boolean;
    eventId?: string;
    guestId?: string;
    eventTimePeriod?: "Asubuhi" | "Mchana" | "Jioni" | "Usiku";
    endingTimePeriod?: "Asubuhi" | "Mchana" | "Jioni" | "Usiku";
  };

  if (!phone) {
    res.status(400).json({ success: false, error: "phone is required" });
    return;
  }
  if (template !== "Mwaliko i" && (!personalisation || !personalisation.trim())) {
    res.status(400).json({ success: false, error: "phone and personalisation are required" });
    return;
  }

  try {
    let testImageUrl = imageUrl;
    let testPersonalisation: Record<string, string> | undefined;
    if (template === "Mwaliko i" && guestId && eventId) {
      const [guest, event] = await Promise.all([
        prisma.guest.findFirst({
          where: { id: guestId, eventId },
          select: { firstName: true, lastName: true },
        }),
        prisma.event.findUnique({
          where: { id: eventId },
          select: { name: true, startDate: true, endDate: true },
        }),
      ]);
      const startingPeriod = eventTimePeriod
        || (event?.startDate ? swahiliPeriod(event.startDate) : "Jioni");
      const endingPeriod = endingTimePeriod
        || (event?.endDate ? swahiliPeriod(event.endDate) : startingPeriod);
      const startingTime = event?.startDate
        ? `Saa ${event.startDate.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })} ${startingPeriod}`.trim()
        : `Saa Jioni ${startingPeriod}`.trim();
      const endingTime = event?.endDate
        ? `Saa ${event.endDate.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })} ${endingPeriod}`.trim()
        : startingTime;
      testPersonalisation = {
        mgeni: `${guest?.firstName || ""} ${guest?.lastName || ""}`.trim() || "Mgeni",
        tukio: event?.name || "Tukio",
        tarehe: event?.startDate
          ? event.startDate.toLocaleDateString("en-GB", { dateStyle: "long" })
          : "Tarehe",
        starting: startingTime,
        Ending: endingTime,
        mda: `${startingTime} mpaka ${endingTime}`,
      };
    }
    if (includeImageHeader && guestId && eventId) {
      const guest = await prisma.guest.findFirst({
        where: { id: guestId, eventId },
        select: {
          firstName: true,
          lastName: true,
          qrImageUrl: true,
          invitations: { orderBy: { createdAt: "desc" }, take: 1, select: { cardUrl: true } },
        },
      });
      testImageUrl = guest?.invitations[0]?.cardUrl || guest?.qrImageUrl;
    }
    if (includeImageHeader && !testImageUrl) {
      throw new Error("The selected guest does not have a public card or QR image URL.");
    }
    const data = await testWhatsAppTemplate(
      phone,
      personalisation,
      account,
      template,
      parameter,
      includeImageHeader ? testImageUrl : undefined,
      testPersonalisation
    );
    res.json({ success: true, data });
  } catch (err) {
    res.status(502).json({
      success: false,
      error: err instanceof Error ? err.message : "WhatsApp test failed",
    });
  }
}
