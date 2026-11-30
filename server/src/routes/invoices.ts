import { Router } from "express";
import { z } from "zod";
import { authenticate, requireAdmin, requirePermission, requireStaff } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import * as ctrl from "../controllers/invoices.controller";

const router = Router();
router.use(authenticate, requireStaff);

const nullableString = z.string().nullable().optional();
const itemSchema = z.object({
  name: z.string().trim().min(1),
  description: z.string().optional(),
  quantity: z.number().positive(),
  unitPrice: z.number().nonnegative(),
  taxRate: z.number().min(0).max(100).optional().default(0),
  discountPercent: z.number().min(0).max(100).optional().default(0),
});

const invoiceSchema = z.object({
  clientId: z.string().uuid().optional(),
  clientName: z.string().trim().min(1),
  clientPhone: nullableString,
  clientEmail: z.string().email().nullable().optional(),
  clientAddress: nullableString,
  issueDate: z.string().min(10),
  dueDate: z.string().optional(),
  currency: z.string().length(3).optional(),
  paymentTerms: z.string().optional(),
  notes: z.string().optional(),
  eventId: z.string().uuid().optional(),
  items: z.array(itemSchema).min(1),
});

router.get("/settings", ctrl.getSettings);
router.patch("/settings", requireAdmin, validateBody(z.object({
  businessName: z.string().trim().min(1).optional(),
  tagline: z.string().nullable().optional(),
  address: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  email: z.string().email().nullable().optional(),
  tin: z.string().nullable().optional(),
  logoUrl: z.string().nullable().optional(),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
  currency: z.string().length(3).optional(),
  defaultTaxRate: z.number().min(0).max(100).optional(),
  defaultPaymentTerms: z.string().optional(),
  defaultNotes: z.string().nullable().optional(),
  paymentInstructions: z.string().nullable().optional(),
  mobileMoneyNumber: z.string().nullable().optional(),
}).passthrough()), ctrl.updateSettings);

router.get("/clients", ctrl.listClients);
router.post("/clients", validateBody(z.object({
  name: z.string().trim().min(1),
  company: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  email: z.string().email().nullable().optional(),
  address: z.string().nullable().optional(),
  paymentDetails: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
})), requirePermission("canManageGuests"), ctrl.upsertClient);
router.patch("/clients/:id", validateBody(z.object({
  name: z.string().trim().min(1).optional(),
  company: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  email: z.string().email().nullable().optional(),
  address: z.string().nullable().optional(),
  paymentDetails: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
})), requirePermission("canManageGuests"), ctrl.upsertClient);
router.delete("/clients/:id", requireAdmin, ctrl.deleteClient);

router.get("/catalog", ctrl.listCatalog);
router.post("/catalog", requireAdmin, validateBody(z.object({
  name: z.string().trim().min(1),
  description: z.string().nullable().optional(),
  unit: z.string().nullable().optional(),
  price: z.number().nonnegative(),
  taxRate: z.number().min(0).max(100).optional(),
  discountPercent: z.number().min(0).max(100).optional(),
  active: z.boolean().optional(),
})), ctrl.upsertCatalog);
router.patch("/catalog/:id", requireAdmin, validateBody(z.object({
  name: z.string().trim().min(1).optional(),
  description: z.string().nullable().optional(),
  unit: z.string().nullable().optional(),
  price: z.number().nonnegative().optional(),
  taxRate: z.number().min(0).max(100).optional(),
  discountPercent: z.number().min(0).max(100).optional(),
  active: z.boolean().optional(),
})), ctrl.upsertCatalog);
router.delete("/catalog/:id", requireAdmin, ctrl.deleteCatalog);

router.get("/", ctrl.list);
router.post("/", validateBody(invoiceSchema), ctrl.create);
router.get("/:id", ctrl.get);
router.patch("/:id", validateBody(invoiceSchema), ctrl.update);
router.patch("/:id/status", validateBody(z.object({
  status: z.enum(["SENT", "VOID"]),
})), ctrl.status);
router.post("/:id/payments", validateBody(z.object({
  amount: z.number().positive(),
  method: z.enum(["CASH", "BANK", "MPESA", "AIRTEL_MONEY", "TIGO_PESA", "CARD", "OTHER"]),
  reference: z.string().optional(),
  paidAt: z.string().optional(),
  note: z.string().optional(),
})), ctrl.payment);
router.post("/:id/duplicate", ctrl.duplicate);
router.post("/:id/send", validateBody(z.object({
  channel: z.enum(["SMS", "WHATSAPP", "BOTH"]),
  senderId: z.string().optional(),
  whatsappAccount: z.string().optional(),
  whatsappTemplate: z.string().optional(),
  whatsappMessageParameter: z.string().optional(),
  message: z.string().trim().min(1).optional(),
})), ctrl.send);
router.delete("/:id", requireAdmin, ctrl.remove);

export default router;
