import { prisma } from "../lib/prisma";
import { isNextSmsConfigured } from "../lib/nextsms";
import { ScanPayload, ScanResult } from "../types";
export const WELCOME_SMS_DELAY_MS = 60_000;

export function resolveScanAdmissionCount(requestedAdmissions: number | undefined): number {
  return requestedAdmissions ?? 1;
}

export function buildWelcomeSms(guestName: string, eventName: string): string {
  return [
    `Karibu, ${guestName}.`,
    `Tunafurahi kuwa nawe kwenye ${eventName}. Uthibitisho wa kuingia umekamilika. Tunakutakia wakati Mwema.`,
    "Karibu sana.",
  ].join("\n");
}

export async function processScan(
  payload: ScanPayload,
  staffId: string,
  deviceInfo?: string
): Promise<ScanResult> {
  const identifier = payload.uniqueCode
    ? payload.uniqueCode.trim().toUpperCase().replace(/\s+/g, "")
    : payload.qrCode;
  if (!identifier) {
    return { status: "INVALID_QR", message: "QR code or unique ID is required" };
  }
  const guest = payload.uniqueCode
    ? await prisma.guest.findUnique({
        where: { uniqueCode: identifier },
        include: { event: { select: { name: true } } },
      })
    : await prisma.guest.findUnique({
        where: { qrCode: identifier },
        include: { event: { select: { name: true } } },
      });
  if (!guest) {
    const result: ScanResult = payload.uniqueCode
      ? { status: "INVALID_QR", message: "Unique ID not found" }
      : { status: "INVALID_QR", message: "QR code not found" };
    return result;
  }
  if (guest.eventId !== payload.eventId) {
    const result: ScanResult = { status: "WRONG_EVENT", message: "QR code belongs to a different event" };
    return result;
  }

  if (payload.offlineTimestamp) {
    const originalTimestamp = new Date(payload.offlineTimestamp);
    if (Number.isFinite(originalTimestamp.getTime())) {
      const duplicate = await prisma.scan.findFirst({
        where: {
          guestId: guest.id,
          eventId: payload.eventId,
          staffId,
          syncedFromOffline: true,
          originalTimestamp,
        },
        select: { id: true },
      });
      if (duplicate) {
        return {
          status: "ALREADY_SCANNED",
          message: "This offline scan was already synchronized",
        };
      }
    }
  }

  const admissionCount = resolveScanAdmissionCount(payload.admissionCount);
  if (admissionCount > guest.maxAdmissions) {
    return {
      status: "LIMIT_REACHED",
      guest: {
        id: guest.id,
        firstName: guest.firstName,
        lastName: guest.lastName,
        guestType: guest.guestType,
        maxAdmissions: guest.maxAdmissions,
        admissionsUsed: guest.admissionsUsed,
        tableNumber: guest.tableNumber,
      },
      admissionCount: 0,
      message: `Cannot admit ${admissionCount}; maximum is ${guest.maxAdmissions}`,
    };
  }

  const { admissionsUsed, maxAdmissions, limitReached, welcomeSmsClaimed } = await prisma.$transaction(async (tx) => {
    const updatedGuests = await tx.$queryRaw<Array<{ admissions_used: number }>>`
      UPDATE "guests"
      SET "admissions_used" = "admissions_used" + ${admissionCount},
          "is_checked_in" = TRUE,
          "checked_in_at" = COALESCE("checked_in_at", NOW())
      WHERE "id" = ${guest.id}
        AND "admissions_used" + ${admissionCount} <= "max_admissions"
      RETURNING "admissions_used"
    `;

    if (updatedGuests.length === 0) {
      const currentGuest = await tx.guest.findUnique({
        where: { id: guest.id },
        select: { maxAdmissions: true, admissionsUsed: true },
      });
      if (!currentGuest) throw new Error("Guest was removed while processing the scan");

      await tx.scan.create({
        data: {
          guestId: guest.id,
          eventId: payload.eventId,
          staffId,
          status: "LIMIT_REACHED",
          admissionCount: 0,
          deviceInfo,
        },
      });
      return {
        admissionsUsed: currentGuest.admissionsUsed,
        welcomeSmsClaimed: false,
        limitReached: true,
        maxAdmissions: currentGuest.maxAdmissions,
      };
    }

    await tx.scan.create({
      data: {
        guestId: guest.id,
        eventId: payload.eventId,
        staffId,
        status: "SUCCESS",
        admissionCount,
        deviceInfo,
        syncedFromOffline: !!payload.offlineTimestamp,
        originalTimestamp: payload.offlineTimestamp ? new Date(payload.offlineTimestamp) : undefined,
      },
    });
    let welcomeSmsClaimed = false;
    if (!!guest.phone && isNextSmsConfigured()) {
      const claimed = await tx.guest.updateMany({
        where: { id: guest.id, welcomeSmsAttemptedAt: null },
        data: { welcomeSmsAttemptedAt: new Date() },
      });
      if (claimed.count === 1) {
        welcomeSmsClaimed = true;
      }
    }
    return {
      admissionsUsed: updatedGuests[0].admissions_used,
      welcomeSmsClaimed,
      limitReached: false,
      maxAdmissions: guest.maxAdmissions,
    };
  });

  if (limitReached) {
    return {
      status: "LIMIT_REACHED",
      guest: {
        id: guest.id,
        firstName: guest.firstName,
        lastName: guest.lastName,
        guestType: guest.guestType,
        maxAdmissions,
        admissionsUsed,
        tableNumber: guest.tableNumber,
      },
      message: `Entry limit reached (${admissionsUsed}/${maxAdmissions})`,
    };
  }

  if (welcomeSmsClaimed) {
    void prisma.scheduledMessage.create({
      data: {
        eventId: guest.eventId,
        sentBy: staffId,
        guestIds: [guest.id],
        message: buildWelcomeSms(
          `${guest.firstName} ${guest.lastName}`.trim(),
          guest.event.name
        ),
        channel: "SMS",
        senderId: "Entroncards",
        scheduledAt: new Date(Date.now() + WELCOME_SMS_DELAY_MS),
        idempotencyKey: `welcome-sms:${guest.id}`,
      },
    }).catch((error) => {
      console.error(`[Scan] Could not schedule welcome SMS for guest ${guest.id}:`, error);
      void prisma.guest.update({
        where: { id: guest.id },
        data: { welcomeSmsAttemptedAt: null },
      }).catch(() => {});
    });
  }

  const result: ScanResult = {
    status: "SUCCESS",
    guest: {
      id: guest.id,
      firstName: guest.firstName,
      lastName: guest.lastName,
      guestType: guest.guestType,
      maxAdmissions: guest.maxAdmissions,
      admissionsUsed,
      tableNumber: guest.tableNumber,
    },
    admissionCount,
    message: `Welcome, ${guest.firstName} ${guest.lastName}!`,
  };

  return result;
}

export async function batchSync(
  items: ScanPayload[],
  staffId: string
): Promise<{ synced: number; errors: number }> {
  let synced = 0;
  let errors = 0;
  for (const item of items) {
    try {
      await processScan(item, staffId);
      synced++;
    } catch {
      errors++;
    }
  }
  return { synced, errors };
}

export async function getScans(eventId: string, staffId?: string, page = 1, pageSize = 50) {
  const where: Record<string, unknown> = { eventId };
  if (staffId) where.staffId = staffId;

  const [data, total] = await Promise.all([
    prisma.scan.findMany({
      where,
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy: { createdAt: "desc" },
      include: {
        guest: { select: { firstName: true, lastName: true, guestType: true } },
        staff: { select: { name: true } },
      },
    }),
    prisma.scan.count({ where }),
  ]);

  return { data, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
}

export async function getStaffStats(staffId: string, eventId?: string) {
  const where: Record<string, unknown> = { staffId };
  if (eventId) where.eventId = eventId;
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const todayWhere = { ...where, createdAt: { gte: startOfToday } };

  const [total, byStatus, todayByStatus, recentScans] = await Promise.all([
    prisma.scan.count({ where }),
    prisma.scan.groupBy({ by: ["status"], where, _count: true }),
    prisma.scan.groupBy({ by: ["status"], where: todayWhere, _count: true }),
    prisma.scan.findMany({
      where,
      take: 20,
      orderBy: { createdAt: "desc" },
      include: {
        guest: { select: { firstName: true, lastName: true, guestType: true } },
      },
    }),
  ]);

  const statusMap: Record<string, number> = {};
  byStatus.forEach((s: { status: string; _count: number }) => { statusMap[s.status] = s._count; });

  const todayStatusMap: Record<string, number> = {};
  todayByStatus.forEach((s: { status: string; _count: number }) => { todayStatusMap[s.status] = s._count; });

  return {
    total,
    ...statusMap,
    todayValid: todayStatusMap.SUCCESS ?? 0,
    todayInvalid: (todayStatusMap.INVALID_QR ?? 0)
      + (todayStatusMap.ALREADY_SCANNED ?? 0)
      + (todayStatusMap.LIMIT_REACHED ?? 0)
      + (todayStatusMap.WRONG_EVENT ?? 0),
    recentScans,
  };
}
