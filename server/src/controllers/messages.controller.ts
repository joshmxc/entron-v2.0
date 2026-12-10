import { Request, Response } from "express";
import * as svc from "../services/messages.service";
import { prisma } from "../lib/prisma";
import { randomUUID } from "crypto";
import { writeAuditLog } from "../services/audit.service";

export async function listMessages(req: Request, res: Response) {
  const data = await svc.listMessages(
    req.params.eventId,
    Number(req.query.page) || 1,
    Number(req.query.pageSize) || 50
  );
  res.json({ success: true, ...data });
}

export async function sendMessages(req: Request, res: Response) {
  const { guestIds, message, channel, senderId, whatsappAccount, whatsappTemplate, whatsappMessageParameter, whatsappHeaderImage, date, time, eventTimePeriod, endingTimePeriod, force } = req.body;
  if (!message || !channel) { res.status(400).json({ success: false, error: "message and channel required" }); return; }

  const allGuests = await svc.getEventGuests(req.params.eventId);
  const ids: string[] = guestIds?.length
    ? guestIds
    : allGuests.map((g) => g.id);

  if (date && time) {
    const scheduledAt = new Date(`${date}T${time}:00+03:00`);
    if (!Number.isFinite(scheduledAt.getTime()) || scheduledAt.getTime() <= Date.now()) {
      res.status(400).json({ success: false, error: "Scheduled date and time must be in the future" });
      return;
    }
    const idempotencyKey = `${req.user!.sub}:${req.params.eventId}:${ids.sort().join(",")}:${date}:${time}:${randomUUID()}`;
    const job = await prisma.scheduledMessage.create({
      data: {
        eventId: req.params.eventId,
        sentBy: req.user!.sub,
        guestIds: ids,
        message,
        channel,
        senderId,
        whatsappAccount,
        whatsappTemplate,
        whatsappParameters: {
          messageParameter: whatsappMessageParameter,
          headerImage: whatsappHeaderImage,
          eventTimePeriod,
          endingTimePeriod,
        },
        scheduledAt,
        idempotencyKey,
      },
    });
    res.json({
      success: true,
      data: { sent: 0, failed: 0, scheduled: true, scheduledAt: job.scheduledAt, scheduledId: job.id },
    });
    await writeAuditLog({
      actorId: req.user!.sub,
      action: "MESSAGE_SCHEDULED",
      entityType: "ScheduledMessage",
      entityId: job.id,
      eventId: req.params.eventId,
      metadata: { channel, recipientCount: ids.length, scheduledAt: job.scheduledAt },
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    });
    return;
  }

  const result = await svc.sendBulkMessages({
    eventId: req.params.eventId,
    guestIds: ids,
    message,
    channel,
    senderId,
    whatsappAccount,
    whatsappTemplate,
    whatsappMessageParameter,
    whatsappHeaderImage,
    force: force === true,
    date,
    time,
    eventTimePeriod,
    endingTimePeriod,
    sentBy: req.user!.sub,
  });
  await writeAuditLog({
    actorId: req.user!.sub,
    action: "MESSAGE_SENT",
    entityType: "OutboundMessage",
    eventId: req.params.eventId,
    metadata: { channel, recipientCount: ids.length, sent: result.sent, failed: result.failed },
    ipAddress: req.ip,
    userAgent: req.get("user-agent"),
  });
  res.json({ success: true, data: result });
}

export async function getGuests(req: Request, res: Response) {
  const guests = await svc.getEventGuests(req.params.eventId);
  const data = guests.map(({ invitations, ...guest }) => ({
    ...guest,
    cardUrl: invitations[0]?.cardUrl ?? null,
  }));
  res.json({ success: true, data });
}

export async function getSMSBalance(_req: Request, res: Response) {
  const data = await svc.getSMSBalance();
  res.json({ success: true, data });
}

export async function resendMessage(req: Request, res: Response) {
  const data = await svc.resendMessage(
    req.params.eventId,
    req.params.messageId,
    req.user!.sub
  );
  res.json({ success: true, data });
}
