import { prisma } from "../lib/prisma";
import type { Prisma } from "../../generated/prisma/client";

export type AuditInput = {
  actorId?: string;
  action: string;
  entityType: string;
  entityId?: string;
  eventId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
};

export async function writeAuditLog(input: AuditInput) {
  await prisma.auditLog.create({
    data: {
      actorId: input.actorId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      eventId: input.eventId,
      metadata: input.metadata as Prisma.InputJsonValue | undefined,
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    },
  });
}
