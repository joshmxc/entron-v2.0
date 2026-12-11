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
  nx?: number;
  ny?: number;
  nw?: number;
  nh?: number;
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

function normalizeFields(value: unknown, width: number, height: number): CardField[] {
  if (Array.isArray(value)) {
    return (value as CardField[]).map((field) => {
      let boundField = field;
      if (field.type === "text" && !field.sourceColumn) {
        const text = typeof field.text === "string" ? field.text : "";
        if (
          /guest\s*(name|fullname)|full\s*name/i.test(text)
          || /guest\s*(name|fullname)|full\s*name/i.test(field.label ?? "")
          || text === "{{guest.fullName}}"
          || text === "{{fullName}}"
        ) {
          boundField = { ...field, sourceColumn: "fullName", text: undefined };
        }
      }
      if (Number.isFinite(field.nx) && Number.isFinite(field.ny) && Number.isFinite(field.nw) && Number.isFinite(field.nh)) {
        return {
          ...boundField,
          x: Math.max(0, field.nx! * width),
          y: Math.max(0, field.ny! * height),
          w: Math.max(1, field.nw! * width),
          h: Math.max(1, field.nh! * height),
        };
      }
      return boundField;
    });
  }
  if (value && typeof value === "object") return legacyFieldsToDesign(value as Record<string, unknown>);
  return [];
}

function isPlaceholderTextField(field: CardField): boolean {
  if (field.type !== "text") return false;
  if (field.sourceColumn) return false;
  const text = (field.text ?? "").trim().toLowerCase();
  return text === "" || text === "add text" || text === "guest name";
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

export function resolveCardGuestName(firstName: string | null | undefined, lastName: string | null | undefined): string {
  const name = `${firstName || ""} ${lastName || ""}`.trim();
  if (!name) throw new Error("Guest card cannot render without a first or last name");
  return name;
}

function escapeXml(str: string) {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

function safeColor(value: string | undefined, fallback: string): string {
  return value && /^(#[0-9a-f]{3,8}|transparent)$/i.test(value) ? value : fallback;
}

function resolveServerFont(fontFamily: string | undefined): string {
  const font = (fontFamily ?? "Arial").trim();
  if (/Georgia|Cormorant Garamond|Times New Roman|Playfair Display/i.test(font)) {
    return "Georgia, 'Times New Roman', 'Liberation Serif', serif";
  }
  if (/Arial|Helvetica|Inter/i.test(font)) {
    return "Arial, 'Liberation Sans', 'DejaVu Sans', sans-serif";
  }
  return `${font}, 'Liberation Sans', 'DejaVu Sans', sans-serif`;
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

async function countVisiblePixels(buffer: Buffer): Promise<number> {
  const { data, info } = await sharp(buffer)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let visible = 0;
  for (let index = 3; index < data.length; index += info.channels) {
    if (data[index] > 16) visible++;
  }
  return visible;
}

async function countDifferentPixels(
  before: Buffer,
  after: Buffer,
  left: number,
  top: number,
  width: number,
  height: number
): Promise<number> {
  const [beforeRaw, afterRaw] = await Promise.all([
    sharp(before).extract({ left, top, width, height }).ensureAlpha().raw().toBuffer({ resolveWithObject: true }),
    sharp(after).extract({ left, top, width, height }).ensureAlpha().raw().toBuffer({ resolveWithObject: true }),
  ]);
  if (beforeRaw.info.width !== afterRaw.info.width || beforeRaw.info.height !== afterRaw.info.height) {
    throw new Error("Card verification dimensions do not match");
  }
  let different = 0;
  for (let index = 0; index < beforeRaw.data.length; index += beforeRaw.info.channels) {
    const delta =
      Math.abs(beforeRaw.data[index] - afterRaw.data[index])
      + Math.abs(beforeRaw.data[index + 1] - afterRaw.data[index + 1])
      + Math.abs(beforeRaw.data[index + 2] - afterRaw.data[index + 2]);
    if (delta > 24) different++;
  }
  return different;
}

function textFieldSvg(field: CardField, value: string, width: number, height: number): Buffer {
  const x = Number.isFinite(field.x) ? field.x : 0;
  const y = Number.isFinite(field.y) ? field.y : 0;
  const w = Math.max(1, Number.isFinite(field.w) ? field.w : 1);
  const h = Math.max(1, Number.isFinite(field.h) ? field.h : 1);
  const lineHeight = Math.max(1, Math.min(3, field.lineHeight ?? 1.3));
  const padding = Math.max(0, field.padding ?? 8);
  const availableWidth = Math.max(1, w - padding * 2);
  const availableHeight = Math.max(1, h - padding * 2);
  let fontSize = Math.max(1, Math.min(400, field.fontSize ?? 40));
  let maxCharacters = Math.max(1, Math.floor(availableWidth / (fontSize * 0.58)));
  let lines = wrapText(value, maxCharacters);
  const estimatedWidth = (text: string) =>
    Array.from(text).reduce((sum, char) => sum + (char === " " ? fontSize * 0.34 : fontSize * 0.58), 0);
  while (fontSize > 8 && (
    lines.length * fontSize * lineHeight > availableHeight
    || lines.some((line) => estimatedWidth(line) > availableWidth)
  )) {
    fontSize -= 0.5;
    maxCharacters = Math.max(1, Math.floor(availableWidth / (fontSize * 0.58)));
    lines = wrapText(value, maxCharacters);
  }
  const color = safeColor(field.color, "#332F2A");
  const background = safeColor(field.backgroundColor, "transparent");
  const align = field.align ?? "center";
  const textAnchor = align === "left" ? "start" : align === "right" ? "end" : "middle";
  const textX = align === "left" ? x + padding : align === "right" ? x + w - padding : x + w / 2;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rotation = Number.isFinite(field.rotation) ? field.rotation ?? 0 : 0;
  const backgroundRect = background === "transparent"
    ? ""
    : `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${background}"/>`;
  const totalTextHeight = lines.length * fontSize * lineHeight;
  const firstLineY = cy - (totalTextHeight - fontSize * lineHeight) / 2;
  const textLines = lines.map((line, index) => {
    const textY = firstLineY + index * fontSize * lineHeight;
    const fontFamily = resolveServerFont(field.fontFamily);
    const item = `<text x="${textX}" y="${textY}" dominant-baseline="middle" text-anchor="${textAnchor}" xml:space="preserve" font-family="${escapeXml(fontFamily)}" font-size="${fontSize}" font-weight="${field.fontWeight ?? 400}" font-style="${field.fontStyle ?? "normal"}" letter-spacing="${field.letterSpacing ?? 0}" fill="${color}">${escapeXml(line)}</text>`;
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
      const normalizedFields = normalizeFields(template.fields, width, height);
      const qrFields = normalizedFields.filter((field) => field.type === "qr");
      const textFields = normalizedFields.filter((field) =>
        field.type === "text"
        && !isPlaceholderTextField(field)
        && field.sourceColumn !== "fullName"
      );
      const nameFields = normalizedFields.filter((field) =>
        field.type === "text"
        && field.sourceColumn === "fullName"
        && !isPlaceholderTextField(field)
      );
      const inferredNameFields = nameFields.length ? [] : normalizedFields.filter((field) =>
        field.type === "text"
        && (
          /guest\s*(name|full\s*name)|full\s*name/i.test(field.label ?? "")
          || /guest\s*(name|full\s*name)|full\s*name/i.test(field.text ?? "")
        )
      );
      const nameFieldCandidates = nameFields.length ? nameFields : inferredNameFields;
      if (nameFieldCandidates.length !== 1) {
        throw new Error("Template pre-flight failed: exactly one fullName text layer is required");
      }
      const nameField = nameFieldCandidates[0];
      if (!nameField) {
        throw new Error("Template pre-flight failed: an explicit fullName text layer is required");
      }
      if (qrFields.length === 0) {
        throw new Error("Template pre-flight failed: an explicit QR layer is required");
      }

      for (const field of textFields) {
        const value = textForField(field, guest, event).trim();
        if (!value) continue;
        composites.push({
          input: textFieldSvg(field, value, width, height),
          left: 0,
          top: 0,
        });
      }

      if (nameField) {
        const guestName = resolveCardGuestName(guest.firstName, guest.lastName);
        const x = nameField.x;
        const y = nameField.y;
        const w = Math.max(1, nameField.w);
        const h = Math.max(1, nameField.h);
        const cx = x + w / 2;
        const cy = y + h / 2;
        const padding = Math.max(0, nameField.padding ?? 8);
        const availableWidth = Math.max(1, w - padding * 2);
        let fontSize = Math.max(1, Math.min(400, nameField.fontSize ?? 74));
        while (fontSize > 8 && guestName.length * fontSize * 0.58 > availableWidth) fontSize -= 0.5;
        const align = nameField.align ?? "center";
        const textAnchor = align === "left" ? "start" : align === "right" ? "end" : "middle";
        const textX = align === "left" ? x + padding : align === "right" ? x + w - padding : cx;
        const fontFamily = "DejaVu Sans";
        const nameSvg = Buffer.from(
          `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
            <g transform="rotate(${nameField.rotation ?? 0} ${cx} ${cy})">
              <text x="${textX}" y="${cy}" text-anchor="${textAnchor}" dominant-baseline="middle"
                font-family="${escapeXml(fontFamily)}" font-size="${fontSize}" font-weight="${nameField.fontWeight ?? 700}"
                fill="${safeColor(nameField.color, "#ffffff")}">${escapeXml(guestName)}</text>
            </g>
          </svg>`
        );
        const nameOverlay = await sharp(nameSvg).png().toBuffer();
        const visibleNamePixels = await countVisiblePixels(nameOverlay);
        if (visibleNamePixels < 20) {
          throw new Error(`Card verification failed: guest name rendered no visible pixels for ${guest.id}`);
        }
        composites.push({
          input: nameOverlay,
          left: 0,
          top: 0,
        });
      }

      for (const field of qrFields) {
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

      const cardImage = await sharp(templateImage).composite(composites).jpeg({ quality: 92 }).toBuffer();
      const verifyX = Math.max(0, Math.min(width - 1, Math.floor(nameField.x)));
      const verifyY = Math.max(0, Math.min(height - 1, Math.floor(nameField.y)));
      const verifyW = Math.max(1, Math.min(width - verifyX, Math.floor(nameField.w)));
      const verifyH = Math.max(1, Math.min(height - verifyY, Math.floor(nameField.h)));
      const changedNamePixels = await countDifferentPixels(
        templateImage,
        cardImage,
        verifyX,
        verifyY,
        verifyW,
        verifyH
      );
      if (changedNamePixels < 20) {
        throw new Error(`Card verification failed: final guest name region has no visible changes for ${guest.id}`);
      }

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
