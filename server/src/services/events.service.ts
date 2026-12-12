import { prisma } from "../lib/prisma";
import { randomUUID } from "crypto";
import { scheduleEventReminder } from "./automation.service";

export async function listEvents(activeOnly = false) {
  const events = await prisma.event.findMany({
    where: activeOnly ? { isActive: true } : undefined,
    orderBy: { startDate: "desc" },
    include: { _count: { select: { guests: true, scans: true } } },
  });
  return Promise.all(events.map(async (event) =>
    event.publicGuestListToken
      ? event
      : prisma.event.update({
          where: { id: event.id },
          data: { publicGuestListToken: randomUUID().replace(/-/g, "") },
          include: { _count: { select: { guests: true, scans: true } } },
        })
  ));
}

export async function listAssignedEvents(userId: string, activeOnly = false) {
  const events = await prisma.event.findMany({
    where: {
      ...(activeOnly ? { isActive: true } : {}),
      staffAssignments: { some: { userId } },
    },
    orderBy: { startDate: "desc" },
    include: { _count: { select: { guests: true, scans: true } } },
  });
  return Promise.all(events.map(async (event) =>
    event.publicGuestListToken
      ? event
      : prisma.event.update({
          where: { id: event.id },
          data: { publicGuestListToken: randomUUID().replace(/-/g, "") },
          include: { _count: { select: { guests: true, scans: true } } },
        })
  ));
}

export async function getEvent(id: string) {
  let event = await prisma.event.findUnique({
    where: { id },
    include: {
      _count: { select: { guests: true, scans: true } },
    },
  });
  if (!event) throw { status: 404, message: "Event not found" };
  if (!event.publicGuestListToken) {
    event = await prisma.event.update({
      where: { id },
      data: { publicGuestListToken: randomUUID().replace(/-/g, "") },
      include: { _count: { select: { guests: true, scans: true } } },
    });
  }
  return event;
}

export async function createEvent(data: {
  name: string;
  nameSwahili?: string;
  description?: string;
  venue: string;
  venueSwahili?: string;
  startDate: string;
  endDate?: string;
  bannerUrl?: string;
}, sentBy?: string) {
  const event = await prisma.event.create({
    data: {
      name: data.name,
      publicLookupToken: randomUUID().replace(/-/g, ""),
      publicGuestListToken: randomUUID().replace(/-/g, ""),
      nameSwahili: data.nameSwahili,
      description: data.description,
      venue: data.venue,
      venueSwahili: data.venueSwahili,
      startDate: new Date(data.startDate),
      endDate: data.endDate ? new Date(data.endDate) : undefined,
      bannerUrl: data.bannerUrl,
    },
  });
  return event;
}

export async function updateEvent(id: string, data: Partial<{
  name: string;
  nameSwahili: string;
  description: string;
  venue: string;
  venueSwahili: string;
  startDate: string;
  endDate: string | null;
  bannerUrl: string;
  isActive: boolean;
}>, sentBy?: string) {
  const update: Record<string, unknown> = { ...data };
  if (data.startDate) update.startDate = new Date(data.startDate);
  if (data.endDate) update.endDate = new Date(data.endDate);
  const event = await prisma.event.update({ where: { id }, data: update });
  if (sentBy && data.startDate) {
    await scheduleEventReminder(id, sentBy).catch((error) => {
      console.error(`[Automation] Reminder rescheduling failed for event ${id}:`, error);
    });
  }
  return event;
}

export async function deleteEvent(id: string) {
  await prisma.event.delete({ where: { id } });
}

export async function getEventStats(eventId: string) {
  const [totalGuests, checkedIn, scans, staffScans, rsvpPending, rsvpAttending, rsvpDeclined, rsvpAdmissions] = await Promise.all([
    prisma.guest.count({ where: { eventId } }),
    prisma.guest.count({ where: { eventId, isCheckedIn: true } }),
    prisma.scan.groupBy({
      by: ["status"],
      where: { eventId },
      _count: true,
    }),
    prisma.scan.groupBy({
      by: ["staffId"],
      where: { eventId },
      _count: true,
      orderBy: { _count: { staffId: "desc" } },
    }),
    prisma.guest.count({ where: { eventId, rsvpStatus: "PENDING" } }),
    prisma.guest.count({ where: { eventId, rsvpStatus: "ATTENDING" } }),
    prisma.guest.count({ where: { eventId, rsvpStatus: "DECLINED" } }),
    prisma.guest.aggregate({
      where: { eventId, rsvpStatus: "ATTENDING" },
      _sum: { rsvpAttendees: true },
    }),
  ]);

  const scanMap: Record<string, number> = {};
  scans.forEach((s: { status: string; _count: number }) => { scanMap[s.status] = s._count; });

  return {
    totalGuests,
    checkedIn,
    notCheckedIn: totalGuests - checkedIn,
    attendance: totalGuests > 0 ? Math.round((checkedIn / totalGuests) * 100) : 0,
    rsvp: {
      pending: rsvpPending,
      attending: rsvpAttending,
      declined: rsvpDeclined,
      attendees: rsvpAdmissions._sum.rsvpAttendees ?? 0,
    },
    scans: {
      total: Object.values(scanMap).reduce((a, b) => a + b, 0),
      ...scanMap,
    },
    topStaff: staffScans.slice(0, 5),
  };
}
