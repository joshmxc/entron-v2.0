import { prisma } from "../lib/prisma";
import { generateCards } from "./invitations.service";

export function formatEventTime(date: Date): string {
  return date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

export function formatEventDate(date: Date): string {
  return date.toLocaleDateString("en-GB", { dateStyle: "long" });
}

export function buildEventReminderSms(
  guestName: string,
  eventName: string,
  venue: string,
  startDate: Date
): string {
  return [
    `Kumbusho, ${guestName}.`,
    `${eventName} itafanyika tarehe ${formatEventDate(startDate)} saa ${formatEventTime(startDate)} kwenye ${venue}.`,
    "Tafadhali fika kwa wakati na utumie kadi yako ya kuingia.",
    "Karibu.",
  ].join("\n");
}

export async function generateCardsAfterGuestImport(eventId: string, guestIds: string[]): Promise<void> {
  if (!guestIds.length) return;
  try {
    await generateCards(eventId, null, guestIds);
  } catch (error) {
    console.error(`[Automation] Automatic card generation failed for event ${eventId}:`, error);
  }
}

export async function scheduleEventReminder(
  eventId: string,
  sentBy: string,
  guestIds?: string[]
): Promise<{ scheduled: number }> {
  const event = await prisma.event.findUnique({
    where: { id: eventId },
    select: { id: true, name: true, venue: true, startDate: true },
  });
  if (!event) throw new Error("Event not found");

  const scheduledAt = new Date(event.startDate.getTime() - 24 * 60 * 60 * 1000);
  if (scheduledAt.getTime() <= Date.now()) {
    return { scheduled: 0 };
  }

  const guests = await prisma.guest.findMany({
    where: {
      eventId,
      ...(guestIds?.length ? { id: { in: guestIds } } : {}),
      phone: { not: null },
    },
    select: { id: true, firstName: true, lastName: true, phone: true },
  });

  let scheduled = 0;
  for (const guest of guests) {
    if (!guest.phone) continue;
    const guestName = `${guest.firstName} ${guest.lastName}`.trim();
    const idempotencyKey = `event-reminder:${event.id}:${scheduledAt.toISOString()}:${guest.id}`;
    const existing = await prisma.scheduledMessage.findUnique({ where: { idempotencyKey } });
    if (existing) continue;

    await prisma.scheduledMessage.create({
      data: {
        eventId,
        sentBy,
        guestIds: [guest.id],
        message: buildEventReminderSms(
          guestName,
          event.name,
          event.venue,
          event.startDate
        ),
        channel: "SMS",
        senderId: "Entroncards",
        scheduledAt,
        idempotencyKey,
      },
    });
    scheduled++;
  }

  return { scheduled };
}
