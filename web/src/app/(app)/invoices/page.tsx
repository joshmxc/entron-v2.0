"use client";

import { useState } from "react";
import useSWR from "swr";
import { Plus, ReceiptText, Search, CreditCard, Printer, Trash2 } from "lucide-react";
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

  const filtered = invoices.filter((invoice) =>
    `${invoice.invoiceNumber} ${invoice.clientName} ${invoice.status}`.toLowerCase().includes(search.toLowerCase())
  );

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

      {showForm && (
        <section className="card space-y-4">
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
        </section>
      )}

      <div className="flex items-center gap-2 rounded-lg border border-entron-dark-border px-3">
        <Search className="w-4 h-4 text-slate-500" />
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search invoices" className="!border-0" />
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
              {invoice.status !== "PAID" && invoice.status !== "VOID" && (
                <button type="button" onClick={() => addPayment(invoice)} title="Record payment" className="p-2 text-slate-400 hover:text-green-400"><CreditCard className="h-4 w-4" /></button>
              )}
              <button type="button" onClick={() => printInvoice(invoice)} title="Print invoice" className="p-2 text-slate-400 hover:text-entron-blue"><Printer className="h-4 w-4" /></button>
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
