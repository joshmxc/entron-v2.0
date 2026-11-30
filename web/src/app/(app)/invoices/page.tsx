"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { Plus, ReceiptText, Search, CreditCard, Printer, Trash2, Copy, CheckCircle2, Clock3, AlertCircle, Send, ImageDown, MoreVertical } from "lucide-react";
import api from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";

const fetcher = (url: string) => api.get(url).then((response) => response.data);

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
      await api.post("/invoices", {
        clientName: clientName.trim(),
        clientPhone: clientPhone.trim() || undefined,
        clientAddress: clientAddress.trim() || undefined,
        issueDate: new Date().toISOString().slice(0, 10),
        dueDate: dueDate || undefined,
        currency: "TZS",
        paymentTerms,
        notes,
        items,
      });
      await mutate();
      setShowForm(false);
      setClientName("");
      setClientPhone("");
      setClientAddress("");
      setDueDate("");
      setNotes("");
      setItems([{ name: "", description: "", quantity: 1, unitPrice: 0, taxRate: 0, discountPercent: 0 }]);
      setToast("Invoice created successfully.");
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
      const response = await api.post(`/invoices/${invoice.id}/send`, { channel });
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
      <tr><td>${item.name}</td><td>${item.quantity}</td><td>${money(item.unitPrice, invoice.currency)}</td><td>${money(item.lineTotal, invoice.currency)}</td></tr>
    `).join("");
    const popup = window.open("", "_blank", "width=900,height=1000");
    if (!popup) {
      setToast("Allow pop-ups to print the invoice.");
      return;
    }
    popup.document.write(`<!doctype html><html><head><title>${invoice.invoiceNumber}</title><style>
      body{font-family:Arial,sans-serif;margin:40px;color:#1e293b}h1{color:#51458F}table{width:100%;border-collapse:collapse;margin-top:24px}
      th,td{border-bottom:1px solid #ddd;padding:10px;text-align:left}th:last-child,td:last-child{text-align:right}.totals{margin-left:auto;width:320px;margin-top:24px}
      @media print{@page{size:A4;margin:12mm}}
    </style></head><body><h1>ENTRON INVOICE</h1><p>${invoice.invoiceNumber}</p><p><strong>${invoice.clientName}</strong><br/>${invoice.clientPhone || ""}</p>
    <table><thead><tr><th>Item</th><th>Qty</th><th>Unit Price</th><th>Total</th></tr></thead><tbody>${rowHtml}</tbody></table>
    <table class="totals"><tr><td>Subtotal</td><td>${money(invoice.subtotal, invoice.currency)}</td></tr><tr><td>Tax</td><td>${money(invoice.taxTotal, invoice.currency)}</td></tr><tr><td>Discount</td><td>${money(invoice.discountTotal, invoice.currency)}</td></tr><tr><td><strong>Total</strong></td><td><strong>${money(invoice.total, invoice.currency)}</strong></td></tr><tr><td>Paid</td><td>${money(invoice.amountPaid, invoice.currency)}</td></tr></table>
    ${invoice.notes ? `<p><strong>Notes:</strong> ${invoice.notes}</p>` : ""}</body></html>`);
    popup.document.close();
    popup.focus();
    setTimeout(() => popup.print(), 400);
  };

  const downloadInvoiceImage = async (invoice: Invoice, format: "png" | "jpeg") => {
    const rowHtml = invoice.items.map((item) => `
      <tr>
        <td>${item.name}</td>
        <td style="text-align:right">${item.quantity}</td>
        <td style="text-align:right">${money(item.unitPrice, invoice.currency)}</td>
        <td style="text-align:right">${money(item.lineTotal, invoice.currency)}</td>
      </tr>
    `).join("");

    const container = document.createElement("div");
    container.style.cssText = "position:fixed;left:-10000px;top:0;width:794px;min-height:1123px;padding:48px;background:#fff;color:#1e293b;font-family:Arial,sans-serif;box-sizing:border-box;";
    container.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #51458F;padding-bottom:24px">
        <div><div style="font-size:32px;font-weight:800;color:#51458F">ENTRON</div><div style="margin-top:6px;font-size:18px;font-weight:700">INVOICE</div></div>
        <div style="text-align:right"><div style="font-size:16px;font-weight:700">${invoice.invoiceNumber}</div><div style="margin-top:8px;color:#64748b;font-size:13px">Issued ${date(invoice.issueDate)}</div></div>
      </div>
      <div style="display:flex;justify-content:space-between;margin-top:28px;font-size:14px">
        <div><div style="color:#94a3b8;font-size:11px;font-weight:700;margin-bottom:8px">BILL TO</div><div style="font-weight:700">${invoice.clientName}</div><div style="margin-top:5px;color:#64748b">${invoice.clientPhone || ""}</div></div>
        <div style="text-align:right"><div style="color:#94a3b8;font-size:11px;font-weight:700;margin-bottom:8px">PAYMENT</div><div>${invoice.paymentTerms || "Net 14"}</div><div style="margin-top:5px;color:#64748b">${invoice.dueDate ? `Due ${date(invoice.dueDate)}` : ""}</div></div>
      </div>
      <table style="width:100%;border-collapse:collapse;margin-top:32px;font-size:14px">
        <thead><tr style="border-bottom:1px solid #cbd5e1;color:#64748b"><th style="text-align:left;padding:10px 0">Item</th><th style="text-align:right;padding:10px 0">Qty</th><th style="text-align:right;padding:10px 0">Price</th><th style="text-align:right;padding:10px 0">Total</th></tr></thead>
        <tbody>${rowHtml}</tbody>
      </table>
      <div style="margin-left:auto;margin-top:28px;width:300px;font-size:14px">
        <div style="display:flex;justify-content:space-between;padding:6px 0;color:#64748b"><span>Subtotal</span><strong style="color:#1e293b">${money(invoice.subtotal, invoice.currency)}</strong></div>
        <div style="display:flex;justify-content:space-between;padding:6px 0;color:#64748b"><span>Discount</span><strong style="color:#1e293b">${money(invoice.discountTotal, invoice.currency)}</strong></div>
        <div style="display:flex;justify-content:space-between;padding:6px 0;color:#64748b"><span>Tax</span><strong style="color:#1e293b">${money(invoice.taxTotal, invoice.currency)}</strong></div>
        <div style="display:flex;justify-content:space-between;border-top:2px solid #cbd5e1;margin-top:8px;padding-top:12px;font-size:18px"><span>Total</span><strong>${money(invoice.total, invoice.currency)}</strong></div>
      </div>
      ${invoice.notes ? `<div style="margin-top:36px;border-radius:8px;background:#f8fafc;padding:16px;font-size:13px;color:#475569"><strong>Notes:</strong> ${invoice.notes}</div>` : ""}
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
        <button type="button" onClick={() => setShowForm((value) => !value)} className="btn-primary">
          <Plus className="w-4 h-4" /> New Invoice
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
            <h2 className="font-semibold text-slate-100">New Invoice</h2>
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
              <button type="button" disabled={saving} onClick={createInvoice} className="btn-primary flex-1">{saving ? "Creating..." : "Create Invoice"}</button>
            </div>
          </div>

          <aside className="xl:sticky xl:top-6">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-200">Live Invoice Preview</h3>
              <span className="text-xs text-slate-500">A4</span>
            </div>
            <div className="mx-auto w-full max-w-[440px] overflow-hidden rounded-lg border border-entron-dark-border bg-white text-slate-900 shadow-2xl">
              <div className="border-b border-slate-200 p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xl font-bold text-[#51458F]">ENTRON</p>
                    <p className="text-xs text-slate-500">INVOICE</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-semibold">INV — DRAFT</p>
                    <p className="mt-1 text-xs text-slate-500">{date(new Date().toISOString())}</p>
                  </div>
                </div>
              </div>
              <div className="p-5">
                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div>
                    <p className="mb-1 font-semibold text-slate-400">BILL TO</p>
                    <p className="font-semibold">{clientName || "Client Name"}</p>
                    {clientPhone && <p className="text-slate-500">{clientPhone}</p>}
                    {clientAddress && <p className="text-slate-500">{clientAddress}</p>}
                  </div>
                  <div className="text-right">
                    <p className="mb-1 font-semibold text-slate-400">PAYMENT</p>
                    <p>{paymentTerms || "Net 14"}</p>
                    {dueDate && <p className="text-slate-500">Due {date(dueDate)}</p>}
                  </div>
                </div>
                <table className="mt-5 w-full text-xs">
                  <thead>
                    <tr className="border-y border-slate-200 text-slate-500">
                      <th className="py-2 text-left">Item</th>
                      <th className="py-2 text-right">Qty</th>
                      <th className="py-2 text-right">Price</th>
                      <th className="py-2 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.items.map((item, index) => (
                      <tr key={index} className="border-b border-slate-100">
                        <td className="py-2 pr-2">{item.name || `Item ${index + 1}`}</td>
                        <td className="py-2 text-right">{item.quantity}</td>
                        <td className="py-2 text-right">{money(item.unitPrice)}</td>
                        <td className="py-2 text-right">{money(item.lineTotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="ml-auto mt-5 w-52 space-y-1 text-xs">
                  <div className="flex justify-between"><span className="text-slate-500">Subtotal</span><strong>{money(preview.subtotal)}</strong></div>
                  <div className="flex justify-between"><span className="text-slate-500">Discount</span><strong>{money(preview.discountTotal)}</strong></div>
                  <div className="flex justify-between"><span className="text-slate-500">Tax</span><strong>{money(preview.taxTotal)}</strong></div>
                  <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 text-sm"><span>Total</span><strong>{money(preview.total)}</strong></div>
                </div>
                {notes && <p className="mt-5 rounded bg-slate-50 p-3 text-xs text-slate-600"><strong>Notes:</strong> {notes}</p>}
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
                    <button type="button" onClick={() => { setRowMenuId(null); void downloadInvoiceImage(invoice, "png"); }} className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-slate-300 hover:bg-slate-800"><ImageDown className="h-3.5 w-3.5 text-violet-400" /> Download PNG</button>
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
