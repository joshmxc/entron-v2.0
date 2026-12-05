import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { getEventStats } from "../services/events.service";
import { getStaffStats } from "../services/scans.service";

export async function adminStats(req: Request, res: Response) {
  const { eventId } = req.query;
  if (!eventId) {
    res.status(400).json({ success: false, error: "eventId required" });
    return;
  }

  const [eventStats, staffList] = await Promise.all([
    getEventStats(eventId as string),
    prisma.user.findMany({
      where: { role: "STAFF", isActive: true },
      select: { id: true, name: true },
    }),
  ]);

  const staffStats = await Promise.all(
    staffList.map(async (staff) => ({
      ...staff,
      ...(await getStaffStats(staff.id, eventId as string)),
    }))
  );

  const paymentSummary = await prisma.payment.aggregate({
    where: { eventId: eventId as string, status: "COMPLETED" },
    _sum: { amount: true },
    _count: true,
  });

  res.json({
    success: true,
    data: {
      event: eventStats,
      staff: staffStats,
      payments: {
        total: paymentSummary._count,
        amount: paymentSummary._sum.amount ?? 0,
      },
    },
  });
}

export async function staffDashboard(req: Request, res: Response) {
  const staffId = req.user!.sub;
  const { eventId } = req.query;
  if (!eventId) {
    res.status(400).json({ success: false, error: "eventId required" });
    return;
  }

  const assignment = await prisma.staffEventAssignment.findUnique({
    where: { userId_eventId: { userId: staffId, eventId: eventId as string } },
  });
  if (!assignment) {
    res.status(403).json({ success: false, error: "Event is not assigned to this staff account" });
    return;
  }

  const [eventStats, staffStats] = await Promise.all([
    getEventStats(eventId as string),
    getStaffStats(staffId, eventId as string),
  ]);

  res.json({
    success: true,
    data: {
      event: eventStats,
      staff: staffStats,
    },
  });
}

export async function adminSummary(_req: Request, res: Response) {
  const [events, guests, scans, staffList, payments, invoices, checkedIn, rsvpPending, rsvpAttending, rsvpDeclined, rsvpAttendees] =
    await Promise.all([
      prisma.event.findMany({
        where: { isActive: true },
        select: { id: true, name: true, startDate: true, venue: true },
      }),
      prisma.guest.aggregate({ _count: { _all: true } }),
      prisma.scan.groupBy({ by: ["status"], _count: { _all: true } }),
      prisma.user.findMany({
        where: { role: "STAFF", isActive: true },
        select: { id: true, name: true },
      }),
      prisma.payment.aggregate({
        where: { status: "COMPLETED" },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      prisma.invoice.aggregate({
        _count: { _all: true },
        _sum: { total: true, amountPaid: true },
      }),
      prisma.guest.count({ where: { isCheckedIn: true } }),
      prisma.guest.count({ where: { rsvpStatus: "PENDING" } }),
      prisma.guest.count({ where: { rsvpStatus: "ATTENDING" } }),
      prisma.guest.count({ where: { rsvpStatus: "DECLINED" } }),
      prisma.guest.aggregate({ _sum: { rsvpAttendees: true } }),
    ]);

  const scanMap: Record<string, number> = {};
  for (const scan of scans) scanMap[scan.status] = scan._count._all;
  const totalGuests = guests._count._all;

  res.json({
    success: true,
    data: {
      scope: "all",
      eventCount: events.length,
      events,
      event: {
        totalGuests,
        checkedIn,
        notCheckedIn: totalGuests - checkedIn,
        attendance: totalGuests > 0 ? Math.round((checkedIn / totalGuests) * 100) : 0,
        rsvp: {
          pending: rsvpPending,
          attending: rsvpAttending,
          declined: rsvpDeclined,
          attendees: rsvpAttendees._sum.rsvpAttendees ?? 0,
        },
        scans: {
          total: Object.values(scanMap).reduce((sum, count) => sum + count, 0),
          ...scanMap,
        },
      },
      staff: staffList,
      payments: {
        total: payments._count._all,
        amount: payments._sum.amount ?? 0,
      },
      invoices: {
        total: invoices._count._all,
        amount: invoices._sum.total ?? 0,
        amountPaid: invoices._sum.amountPaid ?? 0,
      },
    },
  });
}

export async function staffSummary(req: Request, res: Response) {
  const staffId = req.user!.sub;
  const assignments = await prisma.staffEventAssignment.findMany({
    where: { userId: staffId },
    select: { eventId: true },
  });
  const eventIds = assignments.map((assignment) => assignment.eventId);

  const [events, guests, checkedIn, rsvpPending, rsvpAttending, rsvpDeclined, rsvpAttendees, scans] =
    await Promise.all([
      prisma.event.findMany({
        where: { id: { in: eventIds }, isActive: true },
        select: { id: true, name: true, startDate: true, venue: true },
      }),
      prisma.guest.count({ where: { eventId: { in: eventIds } } }),
      prisma.guest.count({ where: { eventId: { in: eventIds }, isCheckedIn: true } }),
      prisma.guest.count({ where: { eventId: { in: eventIds }, rsvpStatus: "PENDING" } }),
      prisma.guest.count({ where: { eventId: { in: eventIds }, rsvpStatus: "ATTENDING" } }),
      prisma.guest.count({ where: { eventId: { in: eventIds }, rsvpStatus: "DECLINED" } }),
      prisma.guest.aggregate({
        where: { eventId: { in: eventIds } },
        _sum: { rsvpAttendees: true },
      }),
      prisma.scan.groupBy({
        by: ["status"],
        where: { eventId: { in: eventIds } },
        _count: { _all: true },
      }),
    ]);

  const scanMap: Record<string, number> = {};
  for (const scan of scans) scanMap[scan.status] = scan._count._all;

  res.json({
    success: true,
    data: {
      scope: "assigned",
      eventCount: events.length,
      events,
      event: {
        totalGuests: guests,
        checkedIn,
        notCheckedIn: guests - checkedIn,
        attendance: guests > 0 ? Math.round((checkedIn / guests) * 100) : 0,
        rsvp: {
          pending: rsvpPending,
          attending: rsvpAttending,
          declined: rsvpDeclined,
          attendees: rsvpAttendees._sum.rsvpAttendees ?? 0,
        },
        scans: {
          total: Object.values(scanMap).reduce((sum, count) => sum + count, 0),
          ...scanMap,
        },
      },
    },
  });
}
