import { prisma } from "../lib/prisma";
import { sendSMS, sendWhatsAppMessage } from "../lib/nextsms";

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
      const externalId = await sendWhatsAppMessage(
        invoice.clientPhone,
        defaultMessage,
        options.whatsappAccount,
        options.whatsappTemplate || "wedding_invitation",
        options.whatsappMessageParameter || "var1"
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
