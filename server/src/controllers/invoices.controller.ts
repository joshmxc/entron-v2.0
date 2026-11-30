import { Request, Response } from "express";
import * as service from "../services/invoices.service";

export async function getSettings(_req: Request, res: Response) {
  res.json({ success: true, data: await service.getSettings() });
}

export async function updateSettings(req: Request, res: Response) {
  res.json({ success: true, data: await service.updateSettings(req.body) });
}

export async function listClients(_req: Request, res: Response) {
  res.json({ success: true, data: await service.listClients() });
}

export async function upsertClient(req: Request, res: Response) {
  const data = await service.upsertClient(req.params.id, req.body, req.user!.sub);
  res.status(req.params.id ? 200 : 201).json({ success: true, data });
}

export async function deleteClient(req: Request, res: Response) {
  await service.deleteClient(req.params.id);
  res.json({ success: true, message: "Client deleted" });
}

export async function listCatalog(_req: Request, res: Response) {
  res.json({ success: true, data: await service.listCatalog() });
}

export async function upsertCatalog(req: Request, res: Response) {
  const data = await service.upsertCatalog(req.params.id, req.body);
  res.status(req.params.id ? 200 : 201).json({ success: true, data });
}

export async function deleteCatalog(req: Request, res: Response) {
  await service.deleteCatalog(req.params.id);
  res.json({ success: true, message: "Catalog item deleted" });
}

export async function list(req: Request, res: Response) {
  res.json({ success: true, data: await service.listInvoices(typeof req.query.status === "string" ? req.query.status : undefined) });
}

export async function get(req: Request, res: Response) {
  res.json({ success: true, data: await service.getInvoice(req.params.id) });
}

export async function create(req: Request, res: Response) {
  const data = await service.createInvoice(req.body, req.user!.sub);
  res.status(201).json({ success: true, data });
}

export async function update(req: Request, res: Response) {
  res.json({ success: true, data: await service.updateInvoice(req.params.id, req.body) });
}

export async function status(req: Request, res: Response) {
  res.json({ success: true, data: await service.setInvoiceStatus(req.params.id, req.body.status) });
}

export async function payment(req: Request, res: Response) {
  res.json({ success: true, data: await service.addPayment(req.params.id, req.body, req.user!.sub) });
}

export async function duplicate(req: Request, res: Response) {
  res.status(201).json({ success: true, data: await service.duplicateInvoice(req.params.id, req.user!.sub) });
}

export async function remove(req: Request, res: Response) {
  await service.deleteInvoice(req.params.id);
  res.json({ success: true, message: "Invoice deleted" });
}

export async function send(req: Request, res: Response) {
  const data = await service.sendInvoice(req.params.id, req.body, req.user!.sub);
  res.json({ success: true, data });
}
