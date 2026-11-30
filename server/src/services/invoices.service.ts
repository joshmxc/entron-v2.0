import { prisma } from "../lib/prisma";
import { sendSMS, sendWhatsAppMessage } from "../lib/nextsms";
import sharp from "sharp";
import { storeFile } from "../lib/storage";

export type InvoiceItemInput = {
  name: string;
  description?: string;
  quantity: number;
  unitPrice: number;
  taxRate?: number;
  discountPercent?: number;
};

function decimal(value: unknown, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function round(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function calculateItems(items: InvoiceItemInput[]) {
  let subtotal = 0;
  let discountTotal = 0;
  let taxTotal = 0;

  const calculated = items.map((item, position) => {
    const quantity = Math.max(0, Number(item.quantity) || 0);
    const unitPrice = Math.max(0, Number(item.unitPrice) || 0);
    const taxRate = Math.max(0, Number(item.taxRate) || 0);
    const discountPercent = Math.min(100, Math.max(0, Number(item.discountPercent) || 0));
    const base = quantity * unitPrice;
    const discount = round(base * discountPercent / 100);
    const taxable = base - discount;
    const tax = round(taxable * taxRate / 100);
    const lineTotal = round(taxable + tax);
    subtotal += base;
    discountTotal += discount;
    taxTotal += tax;
    return {
      position,
      name: item.name,
      description: item.description || null,
      quantity,
      unitPrice,
      taxRate,
      discountPercent,
      lineTotal,
    };
  });

  return {
    items: calculated,
    subtotal: round(subtotal),
    discountTotal: round(discountTotal),
    taxTotal: round(taxTotal),
    total: round(subtotal - discountTotal + taxTotal),
  };
}

export async function getSettings() {
  return prisma.invoiceSetting.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1 },
  });
}

export async function updateSettings(data: Record<string, unknown>) {
  return prisma.invoiceSetting.update({
    where: { id: 1 },
    data: {
      businessName: data.businessName == null ? undefined : String(data.businessName),
      tagline: data.tagline == null ? null : String(data.tagline),
      address: data.address == null ? null : String(data.address),
      phone: data.phone == null ? null : String(data.phone),
      email: data.email == null ? null : String(data.email),
      tin: data.tin == null ? null : String(data.tin),
      logoUrl: data.logoUrl == null ? null : String(data.logoUrl),
      accentColor: data.accentColor == null ? undefined : String(data.accentColor),
      currency: data.currency == null ? undefined : String(data.currency),
      defaultTaxRate: data.defaultTaxRate == null ? undefined : Number(data.defaultTaxRate),
      defaultPaymentTerms: data.defaultPaymentTerms == null ? undefined : String(data.defaultPaymentTerms),
      defaultNotes: data.defaultNotes == null ? null : String(data.defaultNotes),
      paymentInstructions: data.paymentInstructions == null ? null : String(data.paymentInstructions),
      mobileMoneyNumber: data.mobileMoneyNumber == null ? null : String(data.mobileMoneyNumber),
    },
  });
}

export async function listClients() {
  return prisma.invoiceClient.findMany({ orderBy: { name: "asc" } });
}

export async function upsertClient(id: string | undefined, data: Record<string, unknown>, userId: string) {
  if (id) {
    return prisma.invoiceClient.update({ where: { id }, data });
  }
  return prisma.invoiceClient.create({
    data: {
      name: String(data.name),
      company: data.company == null ? null : String(data.company),
      phone: data.phone == null ? null : String(data.phone),
      email: data.email == null ? null : String(data.email),
      address: data.address == null ? null : String(data.address),
      paymentDetails: data.paymentDetails == null ? null : String(data.paymentDetails),
      notes: data.notes == null ? null : String(data.notes),
      createdBy: userId,
    },
  });
}

export async function deleteClient(id: string) {
  await prisma.invoiceClient.delete({ where: { id } });
}

export async function listCatalog() {
  return prisma.invoiceCatalogItem.findMany({ orderBy: { name: "asc" } });
}

export async function upsertCatalog(id: string | undefined, data: Record<string, unknown>) {
  const normalized = {
    name: data.name == null ? undefined : String(data.name),
    description: data.description == null ? null : String(data.description),
    unit: data.unit == null ? null : String(data.unit),
    price: data.price == null ? undefined : Number(data.price),
    taxRate: data.taxRate == null ? undefined : Number(data.taxRate),
    discountPercent: data.discountPercent == null ? undefined : Number(data.discountPercent),
    active: data.active == null ? undefined : Boolean(data.active),
  };
  if (id) return prisma.invoiceCatalogItem.update({ where: { id }, data: normalized });
  if (!normalized.name) throw { status: 400, message: "Catalog item name is required" };
  return prisma.invoiceCatalogItem.create({
    data: {
      name: normalized.name,
      description: normalized.description,
      unit: normalized.unit,
      price: normalized.price ?? 0,
      taxRate: normalized.taxRate ?? 18,
      discountPercent: normalized.discountPercent ?? 0,
      active: normalized.active ?? true,
    },
  });
}

export async function deleteCatalog(id: string) {
  await prisma.invoiceCatalogItem.delete({ where: { id } });
}

export async function listInvoices(status?: string) {
  return prisma.invoice.findMany({
    where: status ? { status: status as "DRAFT" | "SENT" | "PARTIAL" | "PAID" | "OVERDUE" | "VOID" } : undefined,
    orderBy: { createdAt: "desc" },
    include: { items: { orderBy: { position: "asc" } }, payments: { orderBy: { paidAt: "desc" } } },
  });
}

export async function getInvoice(id: string) {
  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: { items: { orderBy: { position: "asc" } }, payments: { orderBy: { paidAt: "desc" } } },
  });
  if (!invoice) throw { status: 404, message: "Invoice not found" };
  return invoice;
}

export async function createInvoice(data: {
  clientId?: string;
  clientName: string;
  clientPhone?: string;
  clientEmail?: string;
  clientAddress?: string;
  issueDate: string;
  dueDate?: string;
  currency?: string;
  paymentTerms?: string;
  notes?: string;
  eventId?: string;
  items: InvoiceItemInput[];
}, userId: string) {
  const totals = calculateItems(data.items);
  const count = await prisma.invoice.count();
  let number = `INV-${String(count + 1).padStart(4, "0")}`;
  while (await prisma.invoice.findUnique({ where: { invoiceNumber: number } })) {
    number = `INV-${String(Number(number.replace("INV-", "")) + 1).padStart(4, "0")}`;
  }

  return prisma.invoice.create({
    data: {
      invoiceNumber: number,
      issueDate: new Date(data.issueDate),
      dueDate: data.dueDate ? new Date(data.dueDate) : null,
      clientId: data.clientId || null,
      clientName: data.clientName,
      clientPhone: data.clientPhone || null,
      clientEmail: data.clientEmail || null,
      clientAddress: data.clientAddress || null,
      currency: data.currency || "TZS",
      subtotal: totals.subtotal,
      discountTotal: totals.discountTotal,
      taxTotal: totals.taxTotal,
      total: totals.total,
      paymentTerms: data.paymentTerms || null,
      notes: data.notes || null,
      eventId: data.eventId || null,
      createdBy: userId,
      items: { create: totals.items },
    },
    include: { items: true, payments: true },
  });
}

export async function updateInvoice(id: string, data: {
  clientId?: string;
  clientName: string;
  clientPhone?: string;
  clientEmail?: string;
  clientAddress?: string;
  issueDate: string;
  dueDate?: string;
  currency?: string;
  paymentTerms?: string;
  notes?: string;
  eventId?: string;
  items: InvoiceItemInput[];
}) {
  const totals = calculateItems(data.items);
  return prisma.$transaction(async (tx) => {
    await tx.invoiceItem.deleteMany({ where: { invoiceId: id } });
    return tx.invoice.update({
      where: { id },
      data: {
        issueDate: new Date(data.issueDate),
        dueDate: data.dueDate ? new Date(data.dueDate) : null,
        clientId: data.clientId || null,
        clientName: data.clientName,
        clientPhone: data.clientPhone || null,
        clientEmail: data.clientEmail || null,
        clientAddress: data.clientAddress || null,
        currency: data.currency || "TZS",
        subtotal: totals.subtotal,
        discountTotal: totals.discountTotal,
        taxTotal: totals.taxTotal,
        total: totals.total,
        paymentTerms: data.paymentTerms || null,
        notes: data.notes || null,
        eventId: data.eventId || null,
        items: { create: totals.items },
      },
      include: { items: true, payments: true },
    });
  });
}

export async function setInvoiceStatus(id: string, status: "SENT" | "VOID") {
  return prisma.invoice.update({
    where: { id },
    data: status === "VOID"
      ? { status: "VOID", voidedAt: new Date() }
      : { status: "SENT", sentAt: new Date() },
  });
}

export async function addPayment(id: string, data: {
  amount: number;
  method: "CASH" | "BANK" | "MPESA" | "AIRTEL_MONEY" | "TIGO_PESA" | "CARD" | "OTHER";
  reference?: string;
  paidAt?: string;
  note?: string;
}, userId: string) {
  if (data.amount <= 0) throw { status: 400, message: "Payment amount must be greater than zero" };
  return prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.findUnique({ where: { id } });
    if (!invoice) throw { status: 404, message: "Invoice not found" };
    if (invoice.status === "VOID") throw { status: 400, message: "Cannot pay a voided invoice" };
    await tx.invoicePayment.create({
      data: {
        invoiceId: id,
        amount: data.amount,
        method: data.method,
        reference: data.reference || null,
        paidAt: data.paidAt ? new Date(data.paidAt) : new Date(),
        recordedBy: userId,
        note: data.note || null,
      },
    });
    const payments = await tx.invoicePayment.aggregate({
      where: { invoiceId: id },
      _sum: { amount: true },
    });
    const paid = decimal(payments._sum.amount);
    const total = decimal(invoice.total);
    return tx.invoice.update({
      where: { id },
      data: {
        amountPaid: paid,
        status: paid >= total ? "PAID" : "PARTIAL",
      },
      include: { items: true, payments: { orderBy: { paidAt: "desc" } } },
    });
  });
}

export async function deleteInvoice(id: string) {
  await prisma.invoice.delete({ where: { id } });
}

export async function duplicateInvoice(id: string, userId: string) {
  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: { items: { orderBy: { position: "asc" } } },
  });
  if (!invoice) throw { status: 404, message: "Invoice not found" };

  return createInvoice({
    clientId: invoice.clientId ?? undefined,
    clientName: invoice.clientName,
    clientPhone: invoice.clientPhone ?? undefined,
    clientEmail: invoice.clientEmail ?? undefined,
    clientAddress: invoice.clientAddress ?? undefined,
    issueDate: new Date().toISOString().slice(0, 10),
    dueDate: invoice.dueDate?.toISOString().slice(0, 10),
    currency: invoice.currency,
    paymentTerms: invoice.paymentTerms ?? undefined,
    notes: invoice.notes ?? undefined,
    eventId: invoice.eventId ?? undefined,
    items: invoice.items.map((item) => ({
      name: item.name,
      description: item.description ?? undefined,
      quantity: Number(item.quantity),
      unitPrice: Number(item.unitPrice),
      taxRate: Number(item.taxRate),
      discountPercent: Number(item.discountPercent),
    })),
  }, userId);
}

export async function sendInvoice(
  id: string,
  options: {
    channel: "SMS" | "WHATSAPP" | "BOTH";
    senderId?: string;
    whatsappAccount?: string;
    whatsappTemplate?: string;
    whatsappMessageParameter?: string;
    message?: string;
  },
  userId: string
) {
  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: { items: { orderBy: { position: "asc" } } },
  });
  if (!invoice) throw { status: 404, message: "Invoice not found" };
  if (!invoice.clientPhone) throw { status: 400, message: "The invoice client must have a phone number" };
  if (invoice.status === "VOID") throw { status: 400, message: "A voided invoice cannot be sent" };

  const defaultMessage =
    `Hi ${invoice.clientName},\n` +
    `Your invoice ${invoice.invoiceNumber} for ${decimal(invoice.total).toLocaleString("en-TZ")} ${invoice.currency} is ready.\n` +
    `Items:\n` +
    invoice.items.map((item) =>
      `- ${item.name}: ${decimal(item.quantity)} x ${decimal(item.unitPrice).toLocaleString("en-TZ")} ${invoice.currency} = ${decimal(item.lineTotal).toLocaleString("en-TZ")} ${invoice.currency}`
    ).join("\n") +
    `\nSubtotal: ${decimal(invoice.subtotal).toLocaleString("en-TZ")} ${invoice.currency}\n` +
    `Discount: ${decimal(invoice.discountTotal).toLocaleString("en-TZ")} ${invoice.currency}\n` +
    `Tax: ${decimal(invoice.taxTotal).toLocaleString("en-TZ")} ${invoice.currency}\n` +
    `Total: ${decimal(invoice.total).toLocaleString("en-TZ")} ${invoice.currency}\n` +
    `Due: ${invoice.dueDate ? invoice.dueDate.toLocaleDateString("en-TZ") : "As agreed"}.\n` +
    `${options.message ? `\n${options.message}` : ""}`;

  const results = {
    sent: 0,
    failed: 0,
    details: [] as Array<{ channel: "SMS" | "WHATSAPP"; status: "SENT" | "FAILED"; messageId?: string; error?: string }>,
  };

  if (options.channel === "SMS" || options.channel === "BOTH") {
    const sms = await sendSMS(invoice.clientPhone, defaultMessage, options.senderId);
    await prisma.outboundMessage.create({
      data: {
        sentBy: userId,
        phone: invoice.clientPhone,
        body: defaultMessage,
        channel: "SMS",
        externalId: sms.messageId || null,
        status: sms.status === "SENT" ? "SENT" : "FAILED",
      },
    });
    if (sms.status === "SENT") results.sent++;
    else results.failed++;
    results.details.push({ channel: "SMS", status: sms.status === "SENT" ? "SENT" : "FAILED", messageId: sms.messageId || undefined, error: sms.error });
  }

  if (options.channel === "WHATSAPP" || options.channel === "BOTH") {
    try {
      const safeName = invoice.clientName.replace(/[^a-z0-9]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "client";
      const itemRows = invoice.items.slice(0, 10).map((item, index) => {
        const y = 360 + index * 48;
        const name = escapeXml(item.name.length > 28 ? `${item.name.slice(0, 25)}...` : item.name);
        return `<line x1="88" y1="${y + 24}" x2="706" y2="${y + 24}" stroke="#e2e8f0"/>
          <text x="88" y="${y}" font-family="Arial" font-size="12" fill="#334155">${name}</text>
          <text x="430" y="${y}" font-family="Arial" font-size="12" text-anchor="end" fill="#334155">${decimal(item.quantity)}</text>
          <text x="575" y="${y}" font-family="Arial" font-size="12" text-anchor="end" fill="#334155">${decimal(item.unitPrice).toLocaleString("en-TZ")} ${invoice.currency}</text>
          <text x="706" y="${y}" font-family="Arial" font-size="12" font-weight="700" text-anchor="end" fill="#1e293b">${decimal(item.lineTotal).toLocaleString("en-TZ")} ${invoice.currency}</text>`;
      }).join("");
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="794" height="1123" viewBox="0 0 794 1123">
        <rect width="794" height="1123" fill="#ffffff"/>
        <rect x="48" y="48" width="698" height="1027" rx="16" fill="#ffffff" stroke="#dbe3ef"/>
        <text x="88" y="118" font-family="Arial, sans-serif" font-size="36" font-weight="800" fill="#51458F">Entron Cards</text>
        <text x="88" y="158" font-family="Arial, sans-serif" font-size="22" font-weight="700" fill="#1e293b">INVOICE ${escapeXml(invoice.invoiceNumber)}</text>
        <text x="706" y="118" font-family="Arial, sans-serif" font-size="14" text-anchor="end" fill="#64748b">Issued ${invoice.issueDate.toLocaleDateString("en-TZ")}</text>
        <text x="88" y="220" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="#94a3b8">BILL TO</text>
        <text x="88" y="250" font-family="Arial, sans-serif" font-size="18" font-weight="700" fill="#1e293b">${escapeXml(invoice.clientName)}</text>
        <text x="88" y="276" font-family="Arial, sans-serif" font-size="13" fill="#64748b">${escapeXml(invoice.clientPhone || "")}</text>
        <text x="706" y="220" font-family="Arial, sans-serif" font-size="12" font-weight="700" text-anchor="end" fill="#94a3b8">PAYMENT</text>
        <text x="706" y="250" font-family="Arial, sans-serif" font-size="14" text-anchor="end" fill="#1e293b">${escapeXml(invoice.paymentTerms || "As agreed")}</text>
        <rect x="88" y="316" width="618" height="44" rx="6" fill="#51458F"/>
        <text x="100" y="344" font-family="Arial, sans-serif" font-size="12" font-weight="700" fill="#ffffff">ITEM</text>
        <text x="430" y="344" font-family="Arial, sans-serif" font-size="12" font-weight="700" text-anchor="end" fill="#ffffff">QTY</text>
        <text x="575" y="344" font-family="Arial, sans-serif" font-size="12" font-weight="700" text-anchor="end" fill="#ffffff">UNIT PRICE</text>
        <text x="694" y="344" font-family="Arial, sans-serif" font-size="12" font-weight="700" text-anchor="end" fill="#ffffff">TOTAL</text>
        ${itemRows}
        <rect x="470" y="860" width="236" height="142" rx="8" fill="#f8fafc"/>
        <text x="488" y="892" font-family="Arial, sans-serif" font-size="13" fill="#64748b">Subtotal</text>
        <text x="688" y="892" font-family="Arial, sans-serif" font-size="13" text-anchor="end" fill="#334155">${decimal(invoice.subtotal).toLocaleString("en-TZ")} ${invoice.currency}</text>
        <text x="488" y="924" font-family="Arial, sans-serif" font-size="13" fill="#64748b">Discount</text>
        <text x="688" y="924" font-family="Arial, sans-serif" font-size="13" text-anchor="end" fill="#334155">${decimal(invoice.discountTotal).toLocaleString("en-TZ")} ${invoice.currency}</text>
        <text x="488" y="956" font-family="Arial, sans-serif" font-size="13" fill="#64748b">Tax</text>
        <text x="688" y="956" font-family="Arial, sans-serif" font-size="13" text-anchor="end" fill="#334155">${decimal(invoice.taxTotal).toLocaleString("en-TZ")} ${invoice.currency}</text>
        <rect x="470" y="974" width="236" height="48" rx="6" fill="#51458F"/>
        <text x="488" y="1004" font-family="Arial, sans-serif" font-size="15" font-weight="800" fill="#ffffff">TOTAL DUE</text>
        <text x="688" y="1004" font-family="Arial, sans-serif" font-size="15" font-weight="800" text-anchor="end" fill="#ffffff">${decimal(invoice.total).toLocaleString("en-TZ")} ${invoice.currency}</text>
        <line x1="88" y1="1040" x2="706" y2="1040" stroke="#51458F" stroke-width="2"/>
        <text x="88" y="1068" font-family="Arial, sans-serif" font-size="13" font-weight="700" fill="#51458F">Contact Us</text>
        <text x="88" y="1088" font-family="Arial, sans-serif" font-size="12" fill="#64748b">Entrontz@gmail.com  |  +255 620 299 264</text>
      </svg>`;
      const png = await sharp(Buffer.from(svg)).png().toBuffer();
      const imageUrl = await storeFile(
        "public",
        `invoices/${invoice.id}/${invoice.invoiceNumber}-${safeName}-${Date.now()}.png`,
        png,
        "image/png"
      );

      const externalId = await sendWhatsAppMessage(
        invoice.clientPhone,
        defaultMessage,
        options.whatsappAccount,
        options.whatsappTemplate || "wedding_invitation",
        options.whatsappMessageParameter || "var1",
        imageUrl
      );
      await prisma.outboundMessage.create({
        data: {
          sentBy: userId,
          phone: invoice.clientPhone,
          body: defaultMessage,
          channel: "WHATSAPP",
          externalId,
          status: "SENT",
        },
      });
      results.sent++;
      results.details.push({ channel: "WHATSAPP", status: "SENT", messageId: externalId });
    } catch (error) {
      const message = error instanceof Error ? error.message : "WhatsApp send failed";
      await prisma.outboundMessage.create({
        data: {
          sentBy: userId,
          phone: invoice.clientPhone,
          body: defaultMessage,
          channel: "WHATSAPP",
          status: "FAILED",
        },
      });
      results.failed++;
      results.details.push({ channel: "WHATSAPP", status: "FAILED", error: message });
    }
  }

  if (results.sent > 0) {
    await prisma.invoice.update({
      where: { id },
      data: { status: invoice.status === "DRAFT" ? "SENT" : invoice.status, sentAt: new Date() },
    });
  }

  return results;
}
