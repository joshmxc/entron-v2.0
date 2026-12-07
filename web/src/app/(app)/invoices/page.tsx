"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { Plus, ReceiptText, Search, CreditCard, Printer, Trash2, Copy, CheckCircle2, Clock3, AlertCircle, Send, ImageDown, MoreVertical, Pencil } from "lucide-react";
import api from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";

const fetcher = (url: string) => api.get(url).then((response) => response.data);

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

type InvoiceItem = {
  name: string;
  description?: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
  discountPercent: number;
};

type Invoice = {
  id: string;
  invoiceNumber: string;
  status: "DRAFT" | "SENT" | "PARTIAL" | "PAID" | "OVERDUE" | "VOID";
  clientName: string;
  clientPhone?: string;
  clientAddress?: string;
  issueDate: string;
  dueDate?: string;
  currency: string;
  subtotal: number | string;
  discountTotal: number | string;
  taxTotal: number | string;
  total: number | string;
  amountPaid: number | string;
  paymentTerms?: string;
  notes?: string;
  items: Array<InvoiceItem & { lineTotal: number | string }>;
  payments: Array<{ id: string; amount: number | string; method: string; reference?: string; paidAt: string }>;
};

function money(value: number | string, currency = "TZS") {
  return new Intl.NumberFormat("en-TZ", { maximumFractionDigits: 2 }).format(Number(value) || 0) + ` ${currency}`;
}

function date(value: string) {
  return new Date(value).toLocaleDateString("en-TZ");
}

export default function InvoicesPage() {
  useAuth("ADMIN");
  const { data, mutate, error } = useSWR("/invoices", fetcher);
  const invoices: Invoice[] = data?.data ?? [];
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | Invoice["status"]>("ALL");
  const [sendMenuId, setSendMenuId] = useState<string | null>(null);
  const [rowMenuId, setRowMenuId] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientAddress, setClientAddress] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("Net 14");
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<InvoiceItem[]>([
    { name: "", description: "", quantity: 1, unitPrice: 0, taxRate: 0, discountPercent: 0 },
  ]);

  const preview = useMemo(() => {
    let subtotal = 0;
    let discountTotal = 0;
    let taxTotal = 0;
    const previewItems = items.map((item) => {
      const quantity = Math.max(0, Number(item.quantity) || 0);
      const unitPrice = Math.max(0, Number(item.unitPrice) || 0);
      const taxRate = Math.max(0, Number(item.taxRate) || 0);
      const discountPercent = Math.min(100, Math.max(0, Number(item.discountPercent) || 0));
      const base = quantity * unitPrice;
      const discount = base * discountPercent / 100;
      const taxable = base - discount;
      const tax = taxable * taxRate / 100;
      subtotal += base;
      discountTotal += discount;
      taxTotal += tax;
      return {
        ...item,
        lineTotal: taxable + tax,
      };
    });
    return {
      items: previewItems,
      subtotal,
      discountTotal,
      taxTotal,
      total: subtotal - discountTotal + taxTotal,
    };
  }, [items]);

  const filtered = invoices.filter((invoice) =>
    (statusFilter === "ALL" || invoice.status === statusFilter)
    && `${invoice.invoiceNumber} ${invoice.clientName} ${invoice.status}`.toLowerCase().includes(search.toLowerCase())
  );

  const metrics = useMemo(() => {
    const billed = invoices
      .filter((invoice) => invoice.status !== "DRAFT" && invoice.status !== "VOID")
      .reduce((sum, invoice) => sum + Number(invoice.total || 0), 0);
    const outstanding = invoices
      .filter((invoice) => ["DRAFT", "SENT", "PARTIAL", "OVERDUE"].includes(invoice.status))
      .reduce((sum, invoice) => sum + Math.max(0, Number(invoice.total || 0) - Number(invoice.amountPaid || 0)), 0);
    const overdue = invoices.filter((invoice) => {
      if (!invoice.dueDate || ["PAID", "VOID"].includes(invoice.status)) return false;
      return new Date(invoice.dueDate).getTime() < Date.now();
    }).length;
    const paid = invoices.filter((invoice) => invoice.status === "PAID").length;
    return { billed, outstanding, overdue, paid };
  }, [invoices]);

  const updateItem = (index: number, patch: Partial<InvoiceItem>) => {
    setItems((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item));
  };

  const editInvoice = (invoice: Invoice) => {
    setEditingId(invoice.id);
    setClientName(invoice.clientName);
    setClientPhone(invoice.clientPhone ?? "");
    setClientAddress(invoice.clientAddress ?? "");
    setDueDate(invoice.dueDate ? invoice.dueDate.slice(0, 10) : "");
    setPaymentTerms(invoice.paymentTerms ?? "Net 14");
    setNotes(invoice.notes ?? "");
    setItems(invoice.items.map((item) => ({
      name: item.name,
      description: item.description ?? "",
      quantity: Number(item.quantity),
      unitPrice: Number(item.unitPrice),
      taxRate: Number(item.taxRate),
      discountPercent: Number(item.discountPercent),
    })));
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const createInvoice = async () => {
    if (!clientName.trim()) {
      setToast("Enter the client name.");
      return;
    }
    if (items.some((item) => !item.name.trim() || item.quantity <= 0 || item.unitPrice < 0)) {
      setToast("Complete every invoice item.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        clientName: clientName.trim(),
        clientPhone: clientPhone.trim() || undefined,
        clientAddress: clientAddress.trim() || undefined,
        issueDate: editingId
          ? (invoices.find((invoice) => invoice.id === editingId)?.issueDate.slice(0, 10) ?? new Date().toISOString().slice(0, 10))
          : new Date().toISOString().slice(0, 10),
        dueDate: dueDate || undefined,
        currency: "TZS",
        paymentTerms,
        notes,
        items,
      };
      if (editingId) {
        await api.patch(`/invoices/${editingId}`, payload);
      } else {
        await api.post("/invoices", payload);
      }
      await mutate();
      setShowForm(false);
      setEditingId(null);
      setClientName("");
      setClientPhone("");
      setClientAddress("");
      setDueDate("");
      setNotes("");
      setItems([{ name: "", description: "", quantity: 1, unitPrice: 0, taxRate: 0, discountPercent: 0 }]);
      setToast(editingId ? "Invoice updated successfully." : "Invoice created successfully.");
    } catch (caught) {
      const message = (caught as { response?: { data?: { error?: string } } })?.response?.data?.error;
      setToast(message || "Could not create invoice.");
    } finally {
      setSaving(false);
    }
  };

  const addPayment = async (invoice: Invoice) => {
    const input = window.prompt(`Record payment for ${invoice.invoiceNumber}\nAmount in ${invoice.currency}:`);
    if (!input) return;
    const amount = Number(input.replace(/,/g, ""));
    if (!Number.isFinite(amount) || amount <= 0) {
      setToast("Enter a valid payment amount.");
      return;
    }
    try {
      await api.post(`/invoices/${invoice.id}/payments`, { amount, method: "CASH" });
      await mutate();
      setToast("Payment recorded.");
    } catch (caught) {
      const message = (caught as { response?: { data?: { error?: string } } })?.response?.data?.error;
      setToast(message || "Could not record payment.");
    }
  };

  const duplicateInvoice = async (invoice: Invoice) => {
    try {
      await api.post(`/invoices/${invoice.id}/duplicate`);
      await mutate();
      setToast("Invoice duplicated.");
    } catch {
      setToast("Could not duplicate the invoice.");
    }
  };

  const deleteInvoice = async (invoice: Invoice) => {
    if (!window.confirm(`Delete invoice ${invoice.invoiceNumber}?`)) return;
    try {
      await api.delete(`/invoices/${invoice.id}`);
      await mutate();
      setToast("Invoice deleted.");
    } catch {
      setToast("Could not delete the invoice.");
    }
  };

  const sendInvoice = async (invoice: Invoice, channel: "SMS" | "WHATSAPP" | "BOTH") => {
    if (!invoice.clientPhone) {
      setToast("This invoice has no client phone number.");
      return;
    }
    try {
      const response = await api.post(`/invoices/${invoice.id}/send`, {
        channel,
        senderId: "Entroncards",
      });
      const sent = response.data.data?.sent ?? 0;
      const failed = response.data.data?.failed ?? 0;
      await mutate();
      setToast(sent > 0 ? `Invoice sent (${sent} channel${sent === 1 ? "" : "s"} delivered).` : `Invoice delivery failed (${failed}).`);
    } catch (caught) {
      const message = (caught as { response?: { data?: { error?: string } } })?.response?.data?.error;
      setToast(message || "Could not send the invoice.");
    }
  };

  const printInvoice = (invoice: Invoice) => {
    const rowHtml = invoice.items.map((item) => `
      <tr><td>${escapeHtml(item.name)}</td><td>${escapeHtml(item.quantity)}</td><td>${escapeHtml(money(item.unitPrice, invoice.currency))}</td><td>${escapeHtml(money(item.lineTotal, invoice.currency))}</td></tr>
    `).join("");
    const popup = window.open("", "_blank", "width=900,height=1000");
    if (!popup) {
      setToast("Allow pop-ups to print the invoice.");
      return;
    }
    popup.document.write(`<!doctype html><html><head><title>${escapeHtml(invoice.invoiceNumber)}</title><style>
      body{font-family:Arial,sans-serif;margin:40px;color:#1e293b}h1{color:#51458F}table{width:100%;border-collapse:collapse;margin-top:24px}
      th,td{border-bottom:1px solid #ddd;padding:10px;text-align:left}th:last-child,td:last-child{text-align:right}.totals{margin-left:auto;width:320px;margin-top:24px}
      @media print{@page{size:A4;margin:12mm}}
    </style></head><body><h1>Entron Cards — INVOICE</h1><p>${escapeHtml(invoice.invoiceNumber)}</p><p><strong>${escapeHtml(invoice.clientName)}</strong><br/>${escapeHtml(invoice.clientPhone || "")}</p>
    <table><thead><tr><th>Item</th><th>Qty</th><th>Unit Price</th><th>Total</th></tr></thead><tbody>${rowHtml}</tbody></table>
    <table class="totals"><tr><td>Subtotal</td><td>${escapeHtml(money(invoice.subtotal, invoice.currency))}</td></tr><tr><td>Tax</td><td>${escapeHtml(money(invoice.taxTotal, invoice.currency))}</td></tr><tr><td>Discount</td><td>${escapeHtml(money(invoice.discountTotal, invoice.currency))}</td></tr><tr><td><strong>Total</strong></td><td><strong>${escapeHtml(money(invoice.total, invoice.currency))}</strong></td></tr><tr><td>Paid</td><td>${escapeHtml(money(invoice.amountPaid, invoice.currency))}</td></tr></table>
    ${invoice.notes ? `<p><strong>Notes:</strong> ${escapeHtml(invoice.notes)}</p>` : ""}</body></html>`);
    popup.document.close();
    popup.focus();
    setTimeout(() => popup.print(), 400);
  };

  const downloadInvoiceImage = async (invoice: Invoice, format: "png" | "jpeg") => {
    const rowHtml = invoice.items.map((item) => `
      <tr>
        <td>${escapeHtml(item.name)}</td>
        <td style="text-align:right">${escapeHtml(item.quantity)}</td>
        <td style="text-align:right">${escapeHtml(money(item.unitPrice, invoice.currency))}</td>
        <td style="text-align:right">${escapeHtml(money(item.lineTotal, invoice.currency))}</td>
      </tr>
    `).join("");

    const container = document.createElement("div");
    container.style.cssText = "position:fixed;left:-10000px;top:0;width:794px;min-height:1123px;padding:58px 54px 42px;background:#fff;color:#1e293b;font-family:Arial,sans-serif;box-sizing:border-box;";
    container.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:flex-start">
        <div>
          <div style="width:54px;height:54px;border:7px solid #51458F;border-right-color:transparent;border-radius:50%;position:relative">
            <div style="position:absolute;width:18px;height:18px;border:5px solid #51458F;border-left-color:transparent;border-radius:50%;right:-2px;top:-2px"></div>
          </div>
          <div style="font-size:26px;line-height:25px;font-weight:800;color:#1e293b;margin-top:18px">Entron Cards</div>
        </div>
        <div style="text-align:right">
          <div style="font-size:36px;line-height:36px;font-weight:900;color:#51458F">INVOICE</div>
          <div style="font-size:16px;font-weight:700;color:#1e293b;margin-top:8px">${escapeHtml(date(invoice.issueDate))}</div>
        </div>
      </div>
      <div style="display:flex;justify-content:space-between;margin-top:32px;font-size:12px">
        <div>
          <div style="font-weight:700;color:#1e293b">Office Address</div>
          <div style="margin-top:6px;color:#334155">Entron Cards<br/>Dar es Salaam, Tanzania</div>
        </div>
        <div style="text-align:left;width:260px">
          <div style="font-weight:700;color:#1e293b">To:</div>
          <div style="margin-top:6px;font-weight:700">${escapeHtml(invoice.clientName)}</div>
          ${invoice.clientAddress ? `<div style="color:#334155">${escapeHtml(invoice.clientAddress)}</div>` : ""}
          ${invoice.clientPhone ? `<div style="color:#334155">${escapeHtml(invoice.clientPhone)}</div>` : ""}
        </div>
      </div>
      <table style="width:100%;border-collapse:collapse;margin-top:28px;font-size:12px">
        <thead><tr style="background:#51458F;color:#fff"><th style="text-align:left;padding:12px">Items Description</th><th style="text-align:right;padding:12px">Unit Price</th><th style="text-align:right;padding:12px">Qty</th><th style="text-align:right;padding:12px">Total</th></tr></thead>
        <tbody>${rowHtml}</tbody>
      </table>
      <div style="margin-left:auto;margin-top:22px;width:310px;font-size:13px">
        <div style="display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px solid #cbd5e1"><span style="font-weight:700">SUBTOTAL :</span><strong>${escapeHtml(money(invoice.subtotal, invoice.currency))}</strong></div>
        <div style="display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px solid #cbd5e1"><span style="font-weight:700">Tax VAT 18% :</span><strong>${escapeHtml(money(invoice.taxTotal, invoice.currency))}</strong></div>
        <div style="display:flex;justify-content:space-between;padding:7px 0;border-bottom:1px solid #cbd5e1"><span style="font-weight:700">DISCOUNT % :</span><strong>${escapeHtml(money(invoice.discountTotal, invoice.currency))}</strong></div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;background:#51458F;color:#fff;padding:10px 12px;font-size:16px"><span>TOTAL DUE :</span><strong>${escapeHtml(money(invoice.total, invoice.currency))}</strong></div>
      </div>
      ${invoice.notes ? `<div style="margin-top:18px;border-radius:4px;background:#f8fafc;padding:12px;font-size:12px;color:#475569"><strong>Notes:</strong> ${escapeHtml(invoice.notes)}</div>` : ""}
      <div style="margin-top:70px;text-align:center">
        <div style="font-size:16px;font-weight:800;color:#1e293b">Thank you for your Business</div>
        <div style="height:2px;background:#51458F;margin-top:32px"></div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:24px;margin-top:26px;font-size:10px">
        <div><div style="font-size:13px;font-weight:800;margin-bottom:8px">Contact Us</div><div>Entrontz@gmail.com</div><div>+255 620 299 264</div></div>
        <div><div style="font-size:13px;font-weight:800;margin-bottom:8px">Payment Info:</div><div>Account: Entron</div><div>Method: ${escapeHtml(invoice.paymentTerms || "Net 14")}</div></div>
        <div><div style="font-size:13px;font-weight:800;margin-bottom:8px">Terms &amp; Conditions/Note:</div><div>${escapeHtml(invoice.notes || "Payment is due according to the agreed terms.")}</div></div>
      </div>
    `;
    document.body.appendChild(container);

    try {
      const html2canvas = (await import("html2canvas")).default;
      const canvas = await html2canvas(container, {
        scale: 2,
        backgroundColor: "#ffffff",
        useCORS: true,
      });
      const mime = format === "png" ? "image/png" : "image/jpeg";
      const link = document.createElement("a");
      link.download = `${invoice.invoiceNumber}.${format === "png" ? "png" : "jpg"}`;
      link.href = format === "png"
        ? canvas.toDataURL(mime)
        : canvas.toDataURL(mime, 0.95);
      link.click();
      setToast(`Invoice downloaded as ${format.toUpperCase()}.`);
    } catch {
      setToast("Could not create the invoice image.");
    } finally {
      container.remove();
    }
  };

  return (
    <div className="space-y-6">
      <div className="page-header">
        <div>
          <h1 className="page-title">Invoices</h1>
          <p className="text-sm text-slate-400">Create invoices, record payments, and print receipts.</p>
        </div>
        <button type="button" onClick={() => {
          setEditingId(null);
          setShowForm((value) => !value);
        }} className="btn-primary">
          <Plus className="w-4 h-4" /> {showForm && !editingId ? "Close" : "New Invoice"}
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Total billed", value: money(metrics.billed), icon: <ReceiptText className="h-5 w-5" />, color: "text-entron-blue bg-entron-blue/10" },
          { label: "Outstanding", value: money(metrics.outstanding), icon: <Clock3 className="h-5 w-5" />, color: "text-amber-400 bg-amber-400/10" },
          { label: "Overdue", value: `${metrics.overdue} invoices`, icon: <AlertCircle className="h-5 w-5" />, color: "text-red-400 bg-red-400/10" },
          { label: "Paid", value: `${metrics.paid} invoices`, icon: <CheckCircle2 className="h-5 w-5" />, color: "text-emerald-400 bg-emerald-400/10" },
        ].map((metric) => (
          <div key={metric.label} className="card flex items-center gap-3">
            <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${metric.color}`}>{metric.icon}</div>
            <div>
              <p className="text-xs text-slate-400">{metric.label}</p>
              <p className="mt-0.5 font-semibold text-slate-100">{metric.value}</p>
            </div>
          </div>
        ))}
      </div>

      {showForm && (
        <section className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_440px]">
          <div className="card space-y-4">
            <h2 className="font-semibold text-slate-100">{editingId ? "Edit Invoice" : "New Invoice"}</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="input-group"><span>Client Name</span><input value={clientName} onChange={(event) => setClientName(event.target.value)} /></label>
              <label className="input-group"><span>Phone</span><input value={clientPhone} onChange={(event) => setClientPhone(event.target.value)} /></label>
              <label className="input-group md:col-span-2"><span>Address</span><input value={clientAddress} onChange={(event) => setClientAddress(event.target.value)} /></label>
              <label className="input-group"><span>Due Date</span><input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} /></label>
              <label className="input-group"><span>Payment Terms</span><input value={paymentTerms} onChange={(event) => setPaymentTerms(event.target.value)} /></label>
            </div>
            <div className="space-y-3">
            {items.map((item, index) => (
              <fieldset key={index} className="rounded-lg border border-entron-dark-border p-3">
                <legend className="px-2 text-xs font-semibold text-slate-400">Item {index + 1}</legend>
                <div className="grid gap-3 md:grid-cols-[2fr_1fr_1fr_1fr_1fr]">
                  <label className="input-group">
                    <span>What are you charging for?</span>
                    <input aria-label="What are you charging for" value={item.name} onChange={(event) => updateItem(index, { name: event.target.value })} placeholder="e.g. Wedding card design" />
                  </label>
                  <label className="input-group">
                    <span>How many?</span>
                    <input aria-label="How many" type="number" min="0" step="0.01" value={item.quantity} onChange={(event) => updateItem(index, { quantity: Number(event.target.value) })} placeholder="e.g. 1" />
                  </label>
                  <label className="input-group">
                    <span>Price for one (TZS)</span>
                    <input aria-label="Price for one" type="number" min="0" value={item.unitPrice} onChange={(event) => updateItem(index, { unitPrice: Number(event.target.value) })} placeholder="e.g. 50000" />
                  </label>
                  <label className="input-group">
                    <span>Tax to add (%)</span>
                    <input aria-label="Tax to add" type="number" min="0" max="100" value={item.taxRate} onChange={(event) => updateItem(index, { taxRate: Number(event.target.value) })} placeholder="Usually 0 or 18" />
                  </label>
                  <label className="input-group">
                    <span>Discount (%)</span>
                    <input aria-label="Discount percent" type="number" min="0" max="100" value={item.discountPercent} onChange={(event) => updateItem(index, { discountPercent: Number(event.target.value) })} placeholder="Usually 0" />
                  </label>
                </div>
              </fieldset>
            ))}
            <button type="button" onClick={() => setItems((current) => [...current, { name: "", description: "", quantity: 1, unitPrice: 0, taxRate: 0, discountPercent: 0 }])} className="btn-secondary">
              <Plus className="w-4 h-4" /> Add Item
            </button>
            </div>
            <label className="input-group"><span>Notes</span><textarea value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
            <div className="flex gap-3">
              <button type="button" onClick={() => setShowForm(false)} className="btn-secondary flex-1">Cancel</button>
              <button type="button" disabled={saving} onClick={createInvoice} className="btn-primary flex-1">
                {saving ? (editingId ? "Saving..." : "Creating...") : (editingId ? "Save Changes" : "Create Invoice")}
              </button>
            </div>
          </div>

          <aside className="xl:sticky xl:top-6">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-200">Live Invoice Preview</h3>
              <span className="text-xs text-slate-500">A4</span>
            </div>
            <div className="mx-auto w-full max-w-[440px] overflow-hidden rounded-lg border border-entron-dark-border bg-white text-slate-900 shadow-2xl">
              <div className="p-7">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="h-10 w-10 rounded-full border-[5px] border-[#51458F] border-r-transparent" />
                    <p className="mt-3 text-lg font-extrabold leading-5 text-slate-900">Entron Cards</p>
                  </div>
                  <div className="text-right">
                    <p className="text-2xl font-black text-[#51458F]">INVOICE</p>
                    <p className="mt-2 text-xs font-bold text-slate-800">{date(new Date().toISOString())}</p>
                  </div>
                </div>
                <div className="mt-6 grid grid-cols-2 text-[10px]">
                  <div><p className="font-bold text-slate-900">Office Address</p><p className="mt-1 text-slate-600">Entron Cards<br/>Dar es Salaam, Tanzania</p></div>
                  <div><p className="font-bold text-slate-900">To:</p><p className="mt-1 font-bold">{clientName || "Client Name"}</p>{clientAddress && <p className="text-slate-600">{clientAddress}</p>}{clientPhone && <p className="text-slate-600">{clientPhone}</p>}</div>
                </div>
                <table className="mt-5 w-full text-[9px]">
                  <thead><tr className="bg-[#51458F] text-white"><th className="p-2 text-left">Items Description</th><th className="p-2 text-right">Unit Price</th><th className="p-2 text-right">Qty</th><th className="p-2 text-right">Total</th></tr></thead>
                  <tbody>{preview.items.map((item, index) => (<tr key={index} className="border-b border-slate-200"><td className="py-2 pr-2">{item.name || `Item ${index + 1}`}</td><td className="py-2 text-right">{money(item.unitPrice)}</td><td className="py-2 text-right">{item.quantity}</td><td className="py-2 text-right">{money(item.lineTotal)}</td></tr>))}</tbody>
                </table>
                <div className="ml-auto mt-4 w-44 text-[9px]">
                  <div className="flex justify-between border-b border-slate-200 py-1.5"><strong>SUBTOTAL:</strong><strong>{money(preview.subtotal)}</strong></div>
                  <div className="flex justify-between border-b border-slate-200 py-1.5"><strong>Tax VAT 18%:</strong><strong>{money(preview.taxTotal)}</strong></div>
                  <div className="flex justify-between border-b border-slate-200 py-1.5"><strong>DISCOUNT %:</strong><strong>{money(preview.discountTotal)}</strong></div>
                  <div className="mt-2 flex justify-between bg-[#51458F] px-2 py-2 text-xs text-white"><strong>TOTAL DUE:</strong><strong>{money(preview.total)}</strong></div>
                </div>
                {notes && <p className="mt-4 bg-slate-50 p-2 text-[9px] text-slate-600"><strong>Notes:</strong> {notes}</p>}
                <p className="mt-8 text-center text-xs font-bold text-slate-900">Thank you for your Business</p>
                <div className="mt-4 h-0.5 bg-[#51458F]" />
                <div className="mt-4 grid grid-cols-3 gap-3 text-[8px]">
                  <div><p className="font-bold">Contact Us</p><p>Entrontz@gmail.com</p><p>+255 620 299 264</p></div>
                  <div><p className="font-bold">Payment Info:</p><p>Account: Entron</p><p>Method: {paymentTerms || "Net 14"}</p></div>
                  <div><p className="font-bold">Terms & Conditions/Note:</p><p>{notes || "Payment is due according to the agreed terms."}</p></div>
                </div>
              </div>
            </div>
          </aside>
        </section>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 overflow-x-auto rounded-lg border border-entron-dark-border p-1">
          {(["ALL", "DRAFT", "SENT", "PARTIAL", "PAID", "OVERDUE", "VOID"] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition ${statusFilter === status ? "bg-entron-blue text-white" : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"}`}
            >
              {status === "ALL" ? "All" : status.charAt(0) + status.slice(1).toLowerCase()}
              {status !== "ALL" && <span className="ml-1 text-[10px] opacity-70">({invoices.filter((invoice) => invoice.status === status).length})</span>}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-entron-dark-border px-3">
          <Search className="w-4 h-4 text-slate-500" />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search invoices" className="!border-0" />
        </div>
      </div>

      {error && <p className="text-sm text-red-400">Could not load invoices. Please refresh and try again.</p>}
      <div className="space-y-3">
        {filtered.map((invoice) => (
          <article key={invoice.id} className="card flex flex-col gap-4 md:flex-row md:items-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-entron-blue/15"><ReceiptText className="h-5 w-5 text-entron-blue" /></div>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-slate-100">{invoice.invoiceNumber} · {invoice.clientName}</p>
              <p className="text-xs text-slate-400">Issued {date(invoice.issueDate)} · {invoice.status}</p>
            </div>
            <div className="text-left md:text-right">
              <p className="font-semibold text-slate-100">{money(invoice.total, invoice.currency)}</p>
              <p className="text-xs text-slate-400">Paid {money(invoice.amountPaid, invoice.currency)}</p>
            </div>
            <div className="flex gap-2">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setRowMenuId(rowMenuId === invoice.id ? null : invoice.id)}
                  title="Invoice actions"
                  className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                >
                  <MoreVertical className="h-4 w-4" />
                </button>
                {rowMenuId === invoice.id && (
                  <div className="absolute right-0 top-full z-40 mt-1 w-52 overflow-hidden rounded-lg border border-entron-dark-border bg-slate-900 py-1 shadow-xl">
                    <button type="button" onClick={() => { setRowMenuId(null); setSendMenuId(invoice.id); }} className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-slate-300 hover:bg-slate-800"><Send className="h-3.5 w-3.5 text-emerald-400" /> Send invoice</button>
                    {sendMenuId === invoice.id && (
                      <div className="border-y border-white/5 py-1">
                        {(["SMS", "WHATSAPP", "BOTH"] as const).map((channel) => (
                          <button key={channel} type="button" onClick={() => { setSendMenuId(null); setRowMenuId(null); void sendInvoice(invoice, channel); }} className="block w-full px-6 py-1.5 text-left text-xs text-slate-400 hover:bg-slate-800 hover:text-slate-200">
                            {channel === "BOTH" ? "SMS + WhatsApp" : channel === "SMS" ? "SMS only" : "WhatsApp only"}
                          </button>
                        ))}
                      </div>
                    )}
                    {invoice.status !== "PAID" && invoice.status !== "VOID" && (
                      <button type="button" onClick={() => { setRowMenuId(null); void addPayment(invoice); }} className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-slate-300 hover:bg-slate-800"><CreditCard className="h-3.5 w-3.5 text-green-400" /> Record payment</button>
                    )}
                    <button type="button" onClick={() => { setRowMenuId(null); printInvoice(invoice); }} className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-slate-300 hover:bg-slate-800"><Printer className="h-3.5 w-3.5 text-entron-blue" /> Print / PDF</button>
                    <button type="button" onClick={() => { setRowMenuId(null); editInvoice(invoice); }} className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-slate-300 hover:bg-slate-800"><Pencil className="h-3.5 w-3.5 text-amber-400" /> Edit Invoice</button>
                    <button type="button" onClick={() => { setRowMenuId(null); void downloadInvoiceImage(invoice, "jpeg"); }} className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-slate-300 hover:bg-slate-800"><ImageDown className="h-3.5 w-3.5 text-violet-400" /> Download JPG</button>
                    <button type="button" onClick={() => { setRowMenuId(null); void duplicateInvoice(invoice); }} className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-slate-300 hover:bg-slate-800"><Copy className="h-3.5 w-3.5 text-slate-400" /> Duplicate</button>
                    <button type="button" onClick={() => { setRowMenuId(null); void deleteInvoice(invoice); }} className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-red-400 hover:bg-red-500/10"><Trash2 className="h-3.5 w-3.5" /> Delete</button>
                  </div>
                )}
              </div>
            </div>
          </article>
        ))}
        {filtered.length === 0 && !error && <p className="py-10 text-center text-sm text-slate-400">No invoices found.</p>}
      </div>

      {toast && (
        <div className="fixed bottom-4 left-1/2 z-[70] -translate-x-1/2 rounded-lg border border-entron-dark-border bg-slate-900 px-4 py-3 text-sm text-slate-100 shadow-xl">
          <div className="flex items-center gap-4"><span>{toast}</span><button type="button" onClick={() => setToast("")} className="text-slate-400">x</button></div>
        </div>
      )}
    </div>
  );
}
