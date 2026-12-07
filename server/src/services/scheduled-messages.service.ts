import { prisma } from "../lib/prisma";
import { sendBulkMessages } from "./messages.service";

export async function processScheduledMessages() {
  const jobs = await prisma.scheduledMessage.findMany({
    where: {
      status: { in: ["PENDING", "FAILED"] },
      scheduledAt: { lte: new Date() },
      attempts: { lt: 3 },
    },
    take: 50,
  });

  let processed = 0;
  let sent = 0;
  let failed = 0;

  for (const job of jobs) {
    const claimed = await prisma.scheduledMessage.updateMany({
      where: { id: job.id, status: { in: ["PENDING", "FAILED"] } },
      data: { status: "PROCESSING", attempts: { increment: 1 } },
    });
    if (claimed.count !== 1) continue;

    try {
      const guestIds = Array.isArray(job.guestIds)
        ? (job.guestIds as unknown[]).filter((value): value is string => typeof value === "string")
        : [];
      const parameters = job.whatsappParameters && typeof job.whatsappParameters === "object"
        ? job.whatsappParameters as Record<string, unknown>
        : {};

      const result = await sendBulkMessages({
        eventId: job.eventId,
        guestIds,
        message: job.message,
        channel: job.channel as "WHATSAPP" | "SMS" | "BOTH",
        senderId: job.senderId ?? undefined,
        whatsappAccount: job.whatsappAccount ?? undefined,
        whatsappTemplate: job.whatsappTemplate ?? undefined,
        whatsappMessageParameter: typeof parameters.messageParameter === "string"
          ? parameters.messageParameter
          : "var1",
        whatsappHeaderImage: parameters.headerImage !== false,
        sentBy: job.sentBy,
      });

      processed++;
      sent += result.sent;
      failed += result.failed;
      await prisma.scheduledMessage.update({
        where: { id: job.id },
        data: {
          status: result.failed > 0 ? "PARTIAL" : "SENT",
          processedAt: new Date(),
          lastError: result.failed > 0 ? `${result.failed} recipient(s) failed` : null,
        },
      });
    } catch (error) {
      failed++;
      await prisma.scheduledMessage.update({
        where: { id: job.id },
        data: {
          status: "FAILED",
          processedAt: new Date(),
          lastError: error instanceof Error ? error.message : String(error),
        },
      });
    }
  }

  return { due: jobs.length, processed, sent, failed };
}
