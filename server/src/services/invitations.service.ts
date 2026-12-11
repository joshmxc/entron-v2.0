import sharp from "sharp";
import QRCode from "qrcode";
import { GuestType } from "../../generated/prisma/client";
import { prisma } from "../lib/prisma";
import { generateQRImage } from "../lib/qrcode";
import { readStoredFile, storeFile } from "../lib/storage";

type CardField = {
  id?: string;
  type: "text" | "qr";
  x: number;
  y: number;
  w: number;
  h: number;
  rotation?: number;
  label?: string;
  sourceColumn?: string | null;
  fallback?: string;
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  fontStyle?: "normal" | "italic";
  color?: string;
  align?: "left" | "center" | "right";
  lineHeight?: number;
  letterSpacing?: number;
  backgroundColor?: string;
  padding?: number;
  qrColor?: string;
  qrBg?: string;
  qrLevel?: "L" | "M" | "Q" | "H";
};

export async function createTemplate(eventId: string, data: {
  name: string;
  fileUrl: string;
  fields: unknown;
  cardType?: GuestType | null;
}) {
  return prisma.invitationTemplate.create({
    data: {
      eventId,
      name: data.name,
      fileUrl: data.fileUrl,
      fields: data.fields as object,
      cardType: data.cardType ?? null,
    },
  });
}

export async function updateTemplate(eventId: string, templateId: string, data: {
  name?: string;
  fileUrl?: string;
  fields?: unknown;
  cardType?: GuestType | null;
}) {
  const template = await prisma.invitationTemplate.findFirst({ where: { id: templateId, eventId } });
  if (!template) throw { status: 404, message: "Card template not found" };

  return prisma.invitationTemplate.update({
    where: { id: templateId },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.fileUrl !== undefined && { fileUrl: data.fileUrl }),
      ...(data.fields !== undefined && { fields: data.fields as object }),
      ...(data.cardType !== undefined && { cardType: data.cardType }),
    },
  });
}

export async function deleteTemplate(eventId: string, templateId: string) {
  const template = await prisma.invitationTemplate.findFirst({ where: { id: templateId, eventId } });
  if (!template) throw { status: 404, message: "Card template not found" };
  await prisma.invitationTemplate.delete({ where: { id: templateId } });
  return template.fileUrl;
}

export async function listTemplates(eventId: string) {
  return prisma.invitationTemplate.findMany({ where: { eventId }, orderBy: { createdAt: "desc" } });
}

function legacyFieldsToDesign(fields: Record<string, unknown>): CardField[] {
  const name = fields.guestName as { x?: number; y?: number; size?: number; color?: string } | undefined;
  const qr = fields.qrCode as { x?: number; y?: number; size?: number } | undefined;
  const nameSize = name?.size ?? 48;
  const qrSize = qr?.size ?? 200;

  return [
    ...(name ? [{
      type: "text" as const,
      x: (name.x ?? 120) - nameSize * 4,
      y: (name.y ?? 160) - nameSize * 0.7,
      w: nameSize * 8,
      h: nameSize * 1.4,
      sourceColumn: "fullName",
      fontSize: nameSize,
      fontWeight: 700,
      color: name.color ?? "#ffffff",
      align: "center" as const,
    }] : []),
    ...(qr ? [{
      type: "qr" as const,
      x: (qr.x ?? 120) - qrSize / 2,
      y: (qr.y ?? 300) - qrSize / 2,
      w: qrSize,
      h: qrSize,
      sourceColumn: "qrCode",
    }] : []),
  ];
}

function normalizeFields(value: unknown): CardField[] {
  if (Array.isArray(value)) {
    return (value as CardField[]).map((field) => {
      if (field.type !== "text") return field;
      if (field.sourceColumn) {
        return field;
      }
      const text = typeof field.text === "string" ? field.text : "";
      if (/guest\s*(name|fullname)|full\s*name/i.test(text) || text === "{{guest.fullName}}" || text === "{{fullName}}") {
        return { ...field, sourceColumn: "fullName", text: undefined };
      }
      return field;
    });
  }
  if (value && typeof value === "object") return legacyFieldsToDesign(value as Record<string, unknown>);
  return [];
}

type CardGuest = {
  firstName: string;
  lastName: string;
  phone: string | null;
  email: string | null;
  organization: string | null;
  guestType: GuestType;
  tableNumber: string | null;
  notes: string | null;
  custom: unknown;
  qrCode: string;
  uniqueCode: string;
};

function valueForBinding(key: string, guest: CardGuest, event: {
  name: string;
  venue: string;
  startDate: Date;
}): string {
  const normalizedKey = key.replace(/^guest\./, "");
  if (normalizedKey.startsWith("custom.")) {
    const custom = guest.custom;
    if (custom && typeof custom === "object" && !Array.isArray(custom)) {
      const value = (custom as Record<string, unknown>)[normalizedKey.slice("custom.".length)];
      return value == null ? "" : String(value);
    }
    return "";
  }
  switch (normalizedKey) {
    case "fullName": {
      const fullName = `${guest.firstName ?? ""} ${guest.lastName ?? ""}`.trim();
      return fullName || "Guest";
    }
    case "firstName": return guest.firstName;
    case "lastName": return guest.lastName;
    case "phone": return guest.phone ?? "";
    case "email": return guest.email ?? "";
    case "organization": return guest.organization ?? "";
    case "guestType": return guest.guestType;
    case "tableNumber": return guest.tableNumber ?? "";
    case "notes": return guest.notes ?? "";
    case "qrCode": return guest.qrCode;
    case "uniqueCode": return guest.uniqueCode;
    case "eventName":
    case "event.name": return event.name;
    case "eventVenue":
    case "event.venue": return event.venue;
    case "eventDate":
    case "event.date": return event.startDate.toLocaleDateString();
    default: return "";
  }
}

function textForField(field: CardField, guest: CardGuest, event: {
  name: string;
  venue: string;
  startDate: Date;
}): string {
  const sourceColumn = field.sourceColumn
    ?? (/guest\s*(name|fullname)|full\s*name/i.test(field.text ?? "")
      ? "fullName"
      : null);
  const value = sourceColumn ? `{{${sourceColumn}}}` : field.text ?? "";
  return value.replace(/\{\{\s*([a-zA-Z0-9_.]+)(?:\s*\|\s*([^}]*))?\s*\}\}/g, (_match, key: string, fallback?: string) =>
    valueForBinding(key, guest, event) || fallback?.trim() || field.fallback || ""
  );
}

function escapeXml(str: string) {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

function safeColor(value: string | undefined, fallback: string): string {
  return value && /^(#[0-9a-f]{3,8}|transparent)$/i.test(value) ? value : fallback;
}

function wrapText(text: string, maxCharacters: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      if (!word) continue;
      const next = line ? `${line} ${word}` : word;
      if (line && next.length > maxCharacters) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    lines.push(line);
  }
  return lines;
}

const PIXEL_FONT: Record<string, string[]> = {
  "A": ["01110","10001","10001","11111","10001","10001","10001"],
  "B": ["11110","10001","10001","11110","10001","10001","11110"],
  "C": ["01111","10000","10000","10000","10000","10000","01111"],
  "D": ["11110","10001","10001","10001","10001","10001","11110"],
  "E": ["11111","10000","10000","11110","10000","10000","11111"],
  "F": ["11111","10000","10000","11110","10000","10000","10000"],
  "G": ["01111","10000","10000","10111","10001","10001","01111"],
  "H": ["10001","10001","10001","11111","10001","10001","10001"],
  "I": ["11111","00100","00100","00100","00100","00100","11111"],
  "J": ["00111","00010","00010","00010","10010","10010","01100"],
  "K": ["10001","10010","10100","11000","10100","10010","10001"],
  "L": ["10000","10000","10000","10000","10000","10000","11111"],
  "M": ["10001","11011","10101","10101","10001","10001","10001"],
  "N": ["10001","11001","11001","10101","10011","10011","10001"],
  "O": ["01110","10001","10001","10001","10001","10001","01110"],
  "P": ["11110","10001","10001","11110","10000","10000","10000"],
  "Q": ["01110","10001","10001","10001","10101","10010","01101"],
  "R": ["11110","10001","10001","11110","10100","10010","10001"],
  "S": ["01111","10000","10000","01110","00001","00001","11110"],
  "T": ["11111","00100","00100","00100","00100","00100","00100"],
  "U": ["10001","10001","10001","10001","10001","10001","01110"],
  "V": ["10001","10001","10001","10001","10001","01010","00100"],
  "W": ["10001","10001","10001","10101","10101","11011","10001"],
  "X": ["10001","10001","01010","00100","01010","10001","10001"],
  "Y": ["10001","10001","01010","00100","00100","00100","00100"],
  "Z": ["11111","00001","00010","00100","01000","10000","11111"],
  " ": ["00000","00000","00000","00000","00000","00000","00000"],
};

function pixelNameSvg(value: string, field: CardField, color: string): string {
  const normalized = value.trim().toUpperCase();
  if (!normalized) return "";
  const chars = [...normalized].filter((char) => PIXEL_FONT[char]);
  const pixelSize = Math.max(3, Math.round(Math.min(field.w / (chars.length * 6 + 2), field.h / 9)));
  const textWidth = chars.length * 6 * pixelSize;
  const textHeight = 7 * pixelSize;
  const cx = field.x + field.w / 2;
  const cy = field.y + field.h / 2;
  const startX = cx - textWidth / 2;
  const startY = cy - textHeight / 2;
  const rects: string[] = [];
  let charIndex = 0;
  for (const char of chars) {
    const pattern = PIXEL_FONT[char];
    pattern.forEach((row, rowIndex) => {
      [...row].forEach((pixel, columnIndex) => {
        if (pixel === "1") {
          rects.push(`<rect x="${Math.round(startX + charIndex * 6 * pixelSize + columnIndex * pixelSize)}" y="${Math.round(startY + rowIndex * pixelSize)}" width="${pixelSize}" height="${pixelSize}" fill="${color}"/>`);
        }
      });
    });
    charIndex++;
  }
  return rects.join("");
}

function textFieldSvg(field: CardField, value: string, width: number, height: number): Buffer {
  if (field.sourceColumn === "fullName") {
    const color = safeColor(field.color, "#ffffff");
    const cx = field.x + field.w / 2;
    const cy = field.y + field.h / 2;
    const rotation = Number.isFinite(field.rotation) ? field.rotation ?? 0 : 0;
    const pixels = pixelNameSvg(value, field, color);
    return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><g transform="rotate(${rotation} ${cx} ${cy})">${pixels}</g></svg>`);
  }
  const x = Number.isFinite(field.x) ? field.x : 0;
  const y = Number.isFinite(field.y) ? field.y : 0;
  const w = Math.max(1, Number.isFinite(field.w) ? field.w : 1);
  const h = Math.max(1, Number.isFinite(field.h) ? field.h : 1);
  const fontSize = Math.max(1, Math.min(400, field.fontSize ?? 40));
  const lineHeight = Math.max(1, Math.min(3, field.lineHeight ?? 1.3));
  const padding = Math.max(0, field.padding ?? 8);
  const color = safeColor(field.color, "#332F2A");
  const background = safeColor(field.backgroundColor, "transparent");
  const align = field.align ?? "center";
  const textAnchor = align === "left" ? "start" : align === "right" ? "end" : "middle";
  const textX = align === "left" ? x + padding : align === "right" ? x + w - padding : x + w / 2;
  const maxCharacters = Math.max(1, Math.floor((w - padding * 2) / (fontSize * 0.58)));
  const lines = wrapText(value, maxCharacters);
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rotation = Number.isFinite(field.rotation) ? field.rotation ?? 0 : 0;
  const backgroundRect = background === "transparent"
    ? ""
    : `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${background}"/>`;
  const textLines = lines.map((line, index) => {
    const textY = cy + (index - (lines.length - 1) / 2) * fontSize * lineHeight;
    const fontFamily = field.sourceColumn === "fullName" ? "DejaVu Sans" : (field.fontFamily ?? "DejaVu Sans");
    const item = `<text x="${textX}" y="${textY}" dominant-baseline="middle" text-anchor="${textAnchor}" font-family="${escapeXml(fontFamily)},sans-serif" font-size="${fontSize}" font-weight="${field.fontWeight ?? 700}" font-style="${field.fontStyle ?? "normal"}" letter-spacing="${field.letterSpacing ?? 0}" fill="${color}">${escapeXml(line)}</text>`;
    return item;
  }).join("");

  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><g transform="rotate(${rotation} ${cx} ${cy})">${backgroundRect}${textLines}</g></svg>`);
}

export async function generateCards(
  eventId: string,
  templateId: string | null,
  guestIds: string[]
): Promise<{ generated: number; failed: number; failedGuestIds: string[] }> {
  const uniqueGuestIds = [...new Set(guestIds)];
  const [allTemplates, event, selectedGuests] = await Promise.all([
    prisma.invitationTemplate.findMany({ where: { eventId } }),
    prisma.event.findUnique({ where: { id: eventId }, select: { name: true, venue: true, startDate: true } }),
    prisma.guest.findMany({
      where: { eventId, id: { in: uniqueGuestIds } },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        phone: true,
        email: true,
        organization: true,
        guestType: true,
        tableNumber: true,
        notes: true,
        custom: true,
        qrCode: true,
        uniqueCode: true,
        qrImageUrl: true,
      },
    }),
  ]);
  if (!event) throw { status: 404, message: "Event not found" };
  if (allTemplates.length === 0) throw { status: 404, message: "No card template found for this event" };
  if (templateId && !allTemplates.some((template) => template.id === templateId)) {
    throw { status: 404, message: "Card template not found for this event" };
  }

  const byType = new Map(allTemplates.map((item) => [item.cardType, item]));

  const fallback = templateId
    ? allTemplates.find((t) => t.id === templateId) ?? null
    : (byType.get(null) ?? allTemplates[0] ?? null);

  let generated = 0;
  let failed = uniqueGuestIds.length - selectedGuests.length;
  const foundGuestIds = new Set(selectedGuests.map((guest) => guest.id));
  const failedGuestIds = uniqueGuestIds.filter((id) => !foundGuestIds.has(id));

  for (const guest of selectedGuests) {
    try {
      const template = byType.get(guest.guestType) ?? fallback;
      if (!template) {
        failed++;
        failedGuestIds.push(guest.id);
        continue;
      }

      // Ensure QR image exists — auto-generate if missing
      let qrImageUrl = guest.qrImageUrl;
      if (!qrImageUrl) {
        qrImageUrl = await generateQRImage(guest.qrCode, eventId);
        await prisma.guest.update({ where: { id: guest.id }, data: { qrImageUrl } });
      }

      const templateImage = await readStoredFile(template.fileUrl, "public");

      const composites: sharp.OverlayOptions[] = [];
      const metadata = await sharp(templateImage).metadata();
      const width = metadata.width ?? 1;
      const height = metadata.height ?? 1;
      const normalizedFields = normalizeFields(template.fields);
      const fields = normalizedFields.some((field) => field.type === "text" && field.sourceColumn === "fullName")
        ? normalizedFields.map((field) => field.type === "text" && field.sourceColumn === "fullName"
          ? {
              ...field,
              sourceColumn: "fullName",
              text: "{{fullName}}",
              fallback: "Guest",
            y: Math.round(height * 0.14),
            h: Math.max(190, Math.round(height * 0.20)),
            w: Math.round(width * 0.84),
            x: Math.round(width * 0.08),
            fontFamily: "pixel",
            fontSize: Math.max(field.fontSize ?? 140, 140),
              fontWeight: 700,
              color: field.color && field.color !== "transparent" ? field.color : "#ffffff",
              align: "center" as const,
            }
          : field)
        : normalizedFields.concat([{
            id: "guest-name-fallback",
            type: "text" as const,
            x: width * 0.1,
            y: height * 0.1,
            w: width * 0.8,
            h: Math.max(100, height * 0.12),
            sourceColumn: "fullName",
            text: "{{fullName}}",
            fallback: "Guest",
            fontFamily: "Arial",
            fontSize: Math.max(74, Math.round(width * 0.055)),
            fontWeight: 700,
            color: "#ffffff",
            align: "center" as const,
            lineHeight: 1.2,
            padding: 8,
            backgroundColor: "transparent",
          }]);
      const textFields: string[] = [];
      const flushTextFields = () => {
        if (!textFields.length) return;
        composites.push({
          input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${textFields.join("")}</svg>`),
          left: 0,
          top: 0,
        });
        textFields.length = 0;
      };

      for (const field of fields) {
        if (field.type === "text") {
          const textValue = field.sourceColumn === "fullName"
            ? `${guest.firstName || ""} ${guest.lastName || ""}`.trim() || "Guest"
            : textForField(field, guest, event);
          textFields.push(textFieldSvg(field, textValue, width, height).toString());
          continue;
        }
        if (field.type !== "qr") continue;
        flushTextFields();

        const qrSize = Math.max(32, Math.min(1024, Math.round(Math.min(field.w, field.h))));
        const qrBuffer = await QRCode.toBuffer(guest.qrCode, {
          type: "png",
          width: qrSize,
          margin: 1,
          errorCorrectionLevel: field.qrLevel ?? "M",
          color: {
            dark: safeColor(field.qrColor, "#0f172a"),
            light: safeColor(field.qrBg, "#ffffff"),
          },
        });
        const { data: rotatedQR, info } = await sharp(qrBuffer)
          .rotate(field.rotation ?? 0, { background: { r: 0, g: 0, b: 0, alpha: 0 } })
          .png()
          .toBuffer({ resolveWithObject: true });
        const centerX = (field.x ?? 0) + (field.w ?? qrSize) / 2;
        const centerY = (field.y ?? 0) + (field.h ?? qrSize) / 2;
        composites.push({
          input: rotatedQR,
          left: Math.max(0, Math.round(centerX - info.width / 2)),
          top: Math.max(0, Math.round(centerY - info.height / 2)),
        });
      }

      flushTextFields();
      const cardImage = await sharp(templateImage).composite(composites).jpeg({ quality: 92 }).toBuffer();

      const cardUrl = await storeFile("public", `invitations/${eventId}/${guest.id}.jpg`, cardImage, "image/jpeg");
      // Find existing invitation for this guest, then update or create
      const existing = await prisma.guestInvitation.findFirst({ where: { guestId: guest.id } });
      if (existing) {
        await prisma.guestInvitation.update({
          where: { id: existing.id },
          data: { cardUrl, templateId: template.id, status: "PENDING" },
        });
      } else {
        await prisma.guestInvitation.create({
          data: { guestId: guest.id, templateId: template.id, cardUrl, status: "PENDING" },
        });
      }

      generated++;
    } catch (err) {
      console.error(`Card generation failed for guest ${guest.id}:`, err);
      failed++;
      failedGuestIds.push(guest.id);
    }
  }

  return { generated, failed, failedGuestIds };
}

export async function listInvitations(eventId: string, page = 1, pageSize = 50) {
  const guests = await prisma.guest.findMany({
    where: { eventId },
    skip: (page - 1) * pageSize,
    take: pageSize,
    include: { invitations: { orderBy: { createdAt: "desc" }, take: 1 } },
  });
  const total = await prisma.guest.count({ where: { eventId } });
  return { data: guests, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
}

export async function updateInvitationStatus(
  messageId: string,
  status: "DELIVERED" | "READ" | "FAILED",
  errorMessage?: string
) {
  const inv = await prisma.guestInvitation.findFirst({ where: { messageId } });
  if (!inv) return;

  const update: Record<string, unknown> = { status };
  if (status === "DELIVERED") update.deliveredAt = new Date();
  if (status === "READ") update.readAt = new Date();
  if (errorMessage) update.errorMessage = errorMessage;

  await prisma.guestInvitation.update({ where: { id: inv.id }, data: update });
}
