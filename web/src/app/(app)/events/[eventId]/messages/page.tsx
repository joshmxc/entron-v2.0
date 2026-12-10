"use client";
import { use, useState, useMemo } from "react";
import useSWR from "swr";
import Link from "next/link";
import {
  ArrowLeft, Send, MessageSquare, Phone, CheckCircle2,
  XCircle, Clock, Search, Users, User, WalletCards, RefreshCw,
} from "lucide-react";
import api from "@/lib/api";

const fetcher = (url: string) => api.get(url).then((r) => r.data);

type EventPeriod = "Asubuhi" | "Mchana" | "Jioni" | "Usiku";

function getEventPeriod(startDate?: string): EventPeriod {
  if (!startDate) return "Jioni";
  const hour = new Date(startDate).getHours();
  if (hour >= 5 && hour < 12) return "Asubuhi";
  if (hour >= 12 && hour < 16) return "Mchana";
  if (hour >= 16 && hour < 20) return "Jioni";
  return "Usiku";
}

type Channel = "WHATSAPP" | "SMS" | "BOTH";
type GuestType = "SINGLE" | "DOUBLE" | "FAMILY" | "VIP";

const CHANNEL_OPTIONS: { value: Channel; label: string; icon: React.ReactNode; color: string }[] = [
  { value: "WHATSAPP", label: "WhatsApp", icon: <MessageSquare className="w-4 h-4" />, color: "border-green-500 bg-green-500/10 text-green-400" },
  { value: "SMS",       label: "SMS",      icon: <Phone className="w-4 h-4" />,          color: "border-blue-500 bg-blue-500/10 text-blue-400" },
  { value: "BOTH",      label: "SMS + WhatsApp", icon: <Send className="w-4 h-4" />,     color: "border-purple-500 bg-purple-500/10 text-purple-400" },
];

const TYPE_LABEL: Record<GuestType, string> = { SINGLE: "Single", DOUBLE: "Double", FAMILY: "Family", VIP: "VIP" };
const TYPE_COLOR: Record<GuestType, string> = { SINGLE: "badge-blue", DOUBLE: "badge-purple", FAMILY: "badge-green", VIP: "badge-yellow" };

const MSG_STATUS_ICON: Record<string, React.ReactNode> = {
  SENT:    <CheckCircle2 className="w-4 h-4 text-blue-400" />,
  FAILED:  <XCircle className="w-4 h-4 text-red-400" />,
  PENDING: <Clock className="w-4 h-4 text-yellow-400" />,
};

interface Guest {
  id: string;
  firstName: string;
  lastName: string;
  phone?: string;
  guestType: GuestType;
  cardUrl?: string;
  uniqueCode?: string;
  isCheckedIn?: boolean;
  sentSms?: boolean;
  sentWhatsapp?: boolean;
}
interface Message { id: string; phone: string; body: string; channel: string; status: string; createdAt: string; sender: { name: string } }

export default function MessagesPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = use(params);

  const { data: guestsData } = useSWR(`/events/${eventId}/messages/guests`, fetcher);
  const { data: historyData, mutate: mutateHistory } = useSWR(`/events/${eventId}/messages?pageSize=100`, fetcher);
  const { data: balanceData, mutate: mutateBalance, isValidating: balanceValidating } = useSWR(`/events/${eventId}/messages/balance`, fetcher);
  const { data: smsStatusData } = useSWR("/sms/status", fetcher);
  const { data: eventData } = useSWR(`/events/${eventId}`, fetcher);

  const guests: Guest[] = guestsData?.data ?? [];
  const history: Message[] = historyData?.data ?? [];
  const event = eventData?.data ?? null;

  // ── Compose state ──
  const [tab, setTab] = useState<"compose" | "history">("compose");
  const [channel, setChannel] = useState<Channel>("WHATSAPP");
  const [message, setMessage] = useState("");
  const [recipientMode, setRecipientMode] = useState<"all" | "type" | "select">("all");
  const [selectedTypes, setSelectedTypes] = useState<Set<GuestType>>(new Set());
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [sending, setSending] = useState(false);
  const [analysisVisible, setAnalysisVisible] = useState(true);
  const [whatsappTestResult, setWhatsappTestResult] = useState<{ message: string } | null>(null);
  const [whatsappTesting, setWhatsappTesting] = useState(false);
  const [sendResult, setSendResult] = useState<{ sent: number; failed: number; details: { name: string; phone: string; status: string; channel: string }[] } | null>(null);
  const [senderId, setSenderId] = useState("");
  const smsStatus = smsStatusData?.data ?? null;
  const senderIds: string[] = smsStatus?.senderIds?.length
    ? smsStatus.senderIds
    : smsStatus?.senderId
      ? [smsStatus.senderId]
      : [];
  const activeSenderId = senderId || smsStatus?.senderId || senderIds[0] || "";
  const whatsappAccounts: string[] = smsStatus?.whatsappAccounts?.length
    ? smsStatus.whatsappAccounts
    : smsStatus?.whatsappAccount
      ? [smsStatus.whatsappAccount]
      : [];
  const whatsappTemplates: string[] = smsStatus?.whatsappTemplates?.length
    ? smsStatus.whatsappTemplates
    : smsStatus?.whatsappTemplate
      ? [smsStatus.whatsappTemplate]
      : [];
  const whatsappTemplateOptions: {
    name: string;
    body?: string;
    buttons?: string[];
    headerImage?: boolean;
    placeholders?: string[];
  }[] = smsStatus?.whatsappTemplateOptions?.length
    ? smsStatus.whatsappTemplateOptions
    : whatsappTemplates.map((name) => ({
        name,
        body: smsStatus?.whatsappTemplateBody,
        buttons: smsStatus?.whatsappTemplateButtons,
        headerImage: smsStatus?.whatsappHeaderImage,
      }));
  const [whatsappAccount, setWhatsappAccount] = useState("");
  const [whatsappTemplate, setWhatsappTemplate] = useState("");
  const [whatsappHeaderImage, setWhatsappHeaderImage] = useState(smsStatus?.whatsappHeaderImage ?? true);
  const [scheduleDate, setScheduleDate] = useState("");
  const [scheduleTime, setScheduleTime] = useState("");
  const [eventTimePeriod, setEventTimePeriod] = useState<EventPeriod | "">("");
  const [endingTimePeriod, setEndingTimePeriod] = useState<EventPeriod | "">("");
  const activeWhatsappAccount = whatsappAccount || smsStatus?.whatsappAccount || whatsappAccounts[0] || "";
  const activeWhatsappTemplate = whatsappTemplate || smsStatus?.whatsappTemplate || whatsappTemplates[0] || "";
  const activeWhatsappTemplateOption = whatsappTemplateOptions.find((template) => template.name === activeWhatsappTemplate)
    || whatsappTemplateOptions[0];
  const activeWhatsappTemplateBody = activeWhatsappTemplateOption?.body
    || smsStatus?.whatsappTemplateBody
    || "Habari {{var1}},\nTafadhali thibitisha kama utahudhuria kwa kuchagua mojawapo ya chaguo hapa chini";
  const activeWhatsappTemplateButtons = activeWhatsappTemplateOption?.buttons
    || smsStatus?.whatsappTemplateButtons
    || ["Yes, I will attend", "Maybe / Not sure"];
  const eventDateLabel = event?.startDate
    ? new Date(event.startDate).toLocaleDateString("en-GB", { dateStyle: "long" })
    : "Event date";
  const eventTimeLabel = event?.startDate
    ? `Saa ${new Date(event.startDate).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })} ${eventTimePeriod || getEventPeriod(event.startDate)}`
    : `Saa Event time${eventTimePeriod ? ` ${eventTimePeriod}` : ""}`;
  const startingTimeLabel = event?.startDate
    ? `Saa ${new Date(event.startDate).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })} ${eventTimePeriod || getEventPeriod(event.startDate)}`
    : `Saa Starting time${eventTimePeriod ? ` ${eventTimePeriod}` : ""}`;
  const endingTimeLabel = event?.endDate
    ? `Saa ${new Date(event.endDate).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })} ${endingTimePeriod || getEventPeriod(event.endDate)}`
    : event?.startDate
      ? `Saa ${new Date(event.startDate).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })} ${endingTimePeriod || getEventPeriod(event.startDate)}`
      : `Saa Ending time${endingTimePeriod ? ` ${endingTimePeriod}` : ""}`;

  const availableGuests = useMemo(() => {
    const seenPhones = new Set<string>();
    return guests.filter((guest) => {
      if (!guest.phone) return false;
      const digits = guest.phone.replace(/\D/g, "");
      const normalized = digits.startsWith("255")
        ? digits
        : digits.startsWith("0") && digits.length === 10
          ? `255${digits.slice(1)}`
          : digits.length === 9 ? `255${digits}` : digits;
      if (seenPhones.has(normalized)) return false;
      seenPhones.add(normalized);
      return true;
    });
  }, [guests, channel]);

  // ── Filtered guest list ──
  const filtered = useMemo(() => {
    return availableGuests.filter((g) => {
      const q = search.toLowerCase();
      return !q || `${g.firstName} ${g.lastName} ${g.phone ?? ""}`.toLowerCase().includes(q);
    });
  }, [availableGuests, search]);

  const resolvedIds = useMemo(() => {
    if (recipientMode === "all") return availableGuests.map((g) => g.id);
    if (recipientMode === "type") return availableGuests.filter((g) => selectedTypes.has(g.guestType)).map((g) => g.id);
    return Array.from(selectedIds).filter((id) => availableGuests.some((guest) => guest.id === id));
  }, [recipientMode, availableGuests, selectedTypes, selectedIds]);

  const guestsWithPhone = availableGuests.length;
  const smsBalance: { balance: number; display: string; channel: string; smsCount: number; whatsappCount: number } | null = balanceData?.data ?? null;

  const toggleType = (t: GuestType) => setSelectedTypes((s) => { const n = new Set(s); n.has(t) ? n.delete(t) : n.add(t); return n; });
  const toggleGuest = (id: string) => setSelectedIds((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const send = async (selectedChannel: Channel = channel) => {
    if (!message.trim()) return;
    setSending(true);
    setSendResult(null);
    try {
      const res = await api.post(`/events/${eventId}/messages/send`, {
        guestIds: resolvedIds,
        message,
        channel: selectedChannel,
        senderId: selectedChannel === "WHATSAPP" ? undefined : activeSenderId,
        whatsappAccount: selectedChannel === "SMS" ? undefined : activeWhatsappAccount,
        whatsappTemplate: selectedChannel === "SMS" ? undefined : activeWhatsappTemplate,
        whatsappMessageParameter: smsStatus?.whatsappMessageParameter || "var1",
        whatsappHeaderImage,
        date: scheduleDate || undefined,
        time: scheduleTime || undefined,
        eventTimePeriod: eventTimePeriod || (event ? getEventPeriod(event.startDate) : undefined),
        endingTimePeriod: endingTimePeriod || (event?.endDate ? getEventPeriod(event.endDate) : undefined),
      });
      setSendResult(res.data.data);
      await mutateHistory();
    } finally {
      setSending(false);
    }
  };

  const charCount = message.length;
  const encodingUnicode = /[^\\x00-\\x7F]/.test(message);
  const smsPages = Math.ceil(charCount / (encodingUnicode ? 70 : 160)) || 1;
  const previewGuest = availableGuests.find((guest) => resolvedIds.includes(guest.id));
  const previewName = previewGuest
    ? `${previewGuest.firstName} ${previewGuest.lastName}`.trim()
    : "{var1}";
  const whatsappPersonalisation = message.trim()
    ? message
      .replace(/\{\{guest\}\}|\{\{name\}\}/g, previewName)
      .replace(/\{\{firstName\}\}/g, previewGuest?.firstName || "{firstName}")
      .replace(/\{\{lastName\}\}/g, previewGuest?.lastName || "{lastName}")
      .replace(/\{\{phone\}\}/g, previewGuest?.phone || "")
      .replace(/\{\{ticket\}\}/g, previewGuest?.guestType || "")
      .replace(/\{\{uniqueId\}\}|\{\{uniqueCode\}\}/g, previewGuest?.uniqueCode || "")
      .replace(/\{\{status\}\}/g, previewGuest?.isCheckedIn ? "Checked In" : "Waiting")
    : previewName;

  const runWhatsAppAnalysis = async () => {
    setAnalysisVisible(true);
    const phone = previewGuest?.phone;
    if (!phone) {
      setWhatsappTestResult(null);
      return;
    }
    setWhatsappTesting(true);
    setWhatsappTestResult(null);
    try {
      const res = await api.post("/sms/whatsapp/test", {
        phone,
        personalisation: activeWhatsappTemplate === "Mwaliko i"
          ? ""
          : whatsappPersonalisation,
        account: activeWhatsappAccount,
        template: activeWhatsappTemplate,
        parameter: smsStatus?.whatsappMessageParameter || "var1",
        imageUrl: previewGuest?.cardUrl,
        includeImageHeader: whatsappHeaderImage,
        eventId,
        guestId: previewGuest?.id,
        eventTimePeriod: eventTimePeriod || (event ? getEventPeriod(event.startDate) : undefined),
        endingTimePeriod: endingTimePeriod || (event?.endDate ? getEventPeriod(event.endDate) : undefined),
      });
      setWhatsappTestResult(res.data.data);
    } finally {
      setWhatsappTesting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Link href={`/events/${eventId}`} className="text-slate-400 hover:text-slate-100">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <h1 className="page-title flex-1">Messages</h1>
        <span className="text-xs text-slate-500">{guestsWithPhone}/{guests.length} available with phone</span>
      </div>

      {smsBalance && (
        <section className="card overflow-hidden p-0">
          <div className="grid gap-0 sm:grid-cols-[minmax(0,1.35fr)_1fr_1fr]">
            <div className="flex items-center gap-4 px-4 py-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-entron-blue/10 text-entron-blue">
                <WalletCards className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">Account Balance</p>
                <p className="mt-1 truncate text-xl font-bold text-slate-100">{smsBalance.display}</p>
                <p className="mt-0.5 text-xs text-slate-500">{smsBalance.channel || "Internet Channel"}</p>
              </div>
              <button
                type="button"
                onClick={() => void mutateBalance()}
                disabled={balanceValidating}
                className="ml-auto rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-slate-100 disabled:opacity-50"
                title="Refresh account balance"
              >
                <RefreshCw className={`h-4 w-4 ${balanceValidating ? "animate-spin" : ""}`} />
              </button>
            </div>
            <div className="border-t border-entron-dark-border px-4 py-4 sm:border-l sm:border-t-0">
              <p className="text-xs font-semibold text-slate-500">Estimated SMS</p>
              <div className="mt-2 flex items-end gap-2">
                <Phone className="mb-1 h-4 w-4 text-blue-400" />
                <p className="text-2xl font-bold text-slate-100">{(smsBalance.smsCount ?? 0).toLocaleString()}</p>
                <span className="mb-1 text-xs text-slate-500">messages</span>
              </div>
            </div>
            <div className="border-t border-entron-dark-border px-4 py-4 sm:border-l sm:border-t-0">
              <p className="text-xs font-semibold text-slate-500">Estimated WhatsApp</p>
              <div className="mt-2 flex items-end gap-2">
                <MessageSquare className="mb-1 h-4 w-4 text-green-400" />
                <p className="text-2xl font-bold text-slate-100">{(smsBalance.whatsappCount ?? 0).toLocaleString()}</p>
                <span className="mb-1 text-xs text-slate-500">messages</span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Tabs */}
      <div className="flex border-b border-entron-dark-border">
        {[
          { key: "compose", label: "Compose", icon: <Send className="w-4 h-4" /> },
          { key: "history", label: "History", icon: <MessageSquare className="w-4 h-4" /> },
        ].map(({ key, label, icon }) => (
          <button key={key} onClick={() => setTab(key as typeof tab)}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors ${tab === key ? "border-entron-blue text-entron-blue" : "border-transparent text-slate-400 hover:text-slate-200"}`}>
            {icon} {label}
          </button>
        ))}
      </div>

      {/* ── COMPOSE ── */}
      {tab === "compose" && (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_330px]">
          <div className="space-y-4 lg:col-start-1">
          {/* Channel selector */}
          <div className="card space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-slate-200 text-sm">Send via</h2>
              <span className="text-xs text-slate-500">Choose one or both gateways</span>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {CHANNEL_OPTIONS.map(({ value, label, icon, color }) => (
                <button key={value} onClick={() => setChannel(value)}
                  className={`flex flex-col items-center gap-2 p-3 rounded-xl border-2 transition-all ${channel === value ? color : "border-entron-dark-border text-slate-400 hover:border-slate-500"}`}>
                  {icon}
                  <span className="text-xs font-medium">{label}</span>
                </button>
              ))}
            </div>
            {(channel === "SMS" || channel === "BOTH") && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1.5">
                  <label className="text-xs text-slate-400">Sender ID <span className="text-red-400">*</span></label>
                  <select value={activeSenderId} onChange={(e) => setSenderId(e.target.value)} className="w-full text-sm">
                    {senderIds.map((id) => <option key={id} value={id}>{id}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs text-slate-400">Destination Country <span className="text-red-400">*</span></label>
                  <input value="Tanzania" readOnly className="w-full text-sm bg-slate-800/60" />
                </div>
              </div>
            )}
            {(channel === "WHATSAPP" || channel === "BOTH") && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="space-y-1.5">
                  <label className="text-xs text-slate-400">WhatsApp Account <span className="text-red-400">*</span></label>
                  <select value={activeWhatsappAccount} onChange={(e) => setWhatsappAccount(e.target.value)} className="w-full text-sm">
                    {whatsappAccounts.map((account) => <option key={account} value={account}>{account} — 255651389518</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-green-400">Choose WhatsApp Template <span className="text-red-400">*</span></label>
                  <div className="grid grid-cols-1 gap-2">
                    {whatsappTemplateOptions.map((template) => {
                      const selected = template.name === activeWhatsappTemplate;
                      return (
                        <button
                          key={template.name}
                          type="button"
                          onClick={() => {
                            setWhatsappTemplate(template.name);
                            if (typeof template.headerImage === "boolean") setWhatsappHeaderImage(template.headerImage);
                          }}
                          className={`w-full rounded-xl border px-3 py-2 text-left transition-all ${
                            selected
                              ? "border-green-500 bg-green-500/10"
                              : "border-entron-dark-border bg-slate-950/20 hover:border-slate-500"
                          }`}
                        >
                          <span className="block truncate text-sm font-semibold text-slate-200">{template.name}</span>
                          {template.name === "Mwaliko i" && (
                            <span className="mt-1 block text-[11px] text-slate-400">
                              Guest, event, date and time invitation
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-xs text-slate-400">Destination Country <span className="text-red-400">*</span></label>
                  <input value="Tanzania" readOnly className="w-full text-sm bg-slate-800/60" />
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-300 sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={whatsappHeaderImage}
                    onChange={(event) => setWhatsappHeaderImage(event.target.checked)}
                    className="accent-green-500"
                  />
                  Template has an image header
                </label>
                <div className="space-y-1.5">
                  <label className="text-xs text-slate-400">Schedule Date</label>
                  <input type="date" value={scheduleDate} onChange={(e) => setScheduleDate(e.target.value)} className="w-full text-sm" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs text-slate-400">Schedule Time (EAT UTC+3)</label>
                  <input type="time" value={scheduleTime} onChange={(e) => setScheduleTime(e.target.value)} className="w-full text-sm" />
                </div>
              </div>
            )}
            {channel === "SMS" && (
              <p className="text-xs text-slate-500">
                Uses the NextSMS standard SMS service.
              </p>
            )}
            {channel === "WHATSAPP" && (
              <p className="text-xs text-slate-500">
                Uses your configured NextSMS WhatsApp account and approved template. The composed message fills its configured placeholder.
              </p>
            )}
            {channel === "BOTH" && (
              <p className="text-xs text-slate-500">
                Each guest will receive both NextSMS WhatsApp (approved template) and SMS messages.
              </p>
            )}
          </div>

          {/* Recipients */}
          <div className="card space-y-3">
            <h2 className="font-semibold text-slate-200 text-sm flex items-center gap-2">
              <Users className="w-4 h-4 text-entron-blue" /> Recipients
            </h2>
            <div className="flex gap-2 flex-wrap">
              {[
                { mode: "all",    label: `All Guests (${availableGuests.length})` },
                { mode: "type",   label: "By Type" },
                { mode: "select", label: "Pick Individually" },
              ].map(({ mode, label }) => (
                <button key={mode} onClick={() => setRecipientMode(mode as typeof recipientMode)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${recipientMode === mode ? "border-entron-blue bg-entron-blue/10 text-entron-blue" : "border-entron-dark-border text-slate-400 hover:border-slate-500"}`}>
                  {label}
                </button>
              ))}
            </div>

            {/* By type */}
            {recipientMode === "type" && (
              <div className="flex flex-wrap gap-2 pt-1">
                {(["SINGLE", "DOUBLE", "FAMILY", "VIP"] as GuestType[]).map((t) => {
                  const count = availableGuests.filter((g) => g.guestType === t).length;
                  return (
                    <button key={t} onClick={() => toggleType(t)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${selectedTypes.has(t) ? "border-entron-blue bg-entron-blue/10 text-entron-blue" : "border-entron-dark-border text-slate-400"}`}>
                      {TYPE_LABEL[t]} ({count})
                    </button>
                  );
                })}
              </div>
            )}

            {/* Individual select */}
            {recipientMode === "select" && (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search guest..."
                    className="w-full pl-9 text-sm" />
                </div>
                <div className="max-h-48 overflow-y-auto space-y-1">
                  {filtered.map((g) => (
                    <label key={g.id} className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-slate-700/40 cursor-pointer">
                      <input type="checkbox" checked={selectedIds.has(g.id)} onChange={() => toggleGuest(g.id)}
                        className="rounded border-slate-600 accent-entron-blue" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-slate-200 truncate">{g.firstName} {g.lastName}</p>
                        {g.phone ? <p className="text-xs text-slate-500">{g.phone}</p> : <p className="text-xs text-red-400">No phone</p>}
                      </div>
                      <span className={`badge text-xs ${TYPE_COLOR[g.guestType]}`}>{TYPE_LABEL[g.guestType]}</span>
                    </label>
                  ))}
                </div>
                {selectedIds.size > 0 && (
                  <p className="text-xs text-entron-blue">{selectedIds.size} selected</p>
                )}
              </div>
            )}

            {/* Count summary */}
            <div className="flex items-center gap-2 pt-1 text-xs text-slate-400">
              <User className="w-3.5 h-3.5" />
              <span><strong className="text-slate-200">{resolvedIds.length}</strong> will receive this message</span>
            </div>
          </div>
          </div>

          <div className="space-y-4">
          {/* Message composer */}
          <div className="card space-y-3">
            <div className="flex items-center justify-between">
            <h2 className="font-semibold text-slate-200 text-sm">
              {channel === "WHATSAPP" || channel === "BOTH" ? "Template Personalisation" : "Message"}
            </h2>
              <span className="text-xs text-slate-500">{charCount} characters</span>
            </div>
            <div className="space-y-1">
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={channel === "WHATSAPP" || channel === "BOTH"
                  ? "Enter the value for {var1}, for example {{name}}"
                  : "Write your message here...\n\nYou can use:\n{{name}} — full name\n{{firstName}} — first name\n{{lastName}} — last name"}
                rows={5}
                className="text-sm w-full"
              />
              <div className="flex justify-between text-xs text-slate-500 px-1">
                <span>Characters: {charCount}</span>
                {(channel === "SMS" || channel === "BOTH") && (
                  <span>{encodingUnicode ? "Unicode" : "GSM"} · SMS: {smsPages} {smsPages === 1 ? "page" : "pages"}</span>
                )}
              </div>
            </div>
            {activeWhatsappTemplate === "Mwaliko i" && (
              <div className="grid grid-cols-1 gap-2 rounded-xl border border-green-700/40 bg-[#071611] p-3 sm:grid-cols-2">
                {[
                  ["Event Name", event?.name || "Event", "{tukio}", null],
                  ["Date of Event", eventDateLabel, "{tarehe}", null],
                  ["Starting Time", startingTimeLabel, "{starting}", "period"],
                  ["Ending Time", endingTimeLabel, "{Ending}", "ending-period"],
                ].map(([label, value, variable, control]) => (
                  <button
                    key={variable}
                    type="button"
                    onClick={() => setMessage((current) => current + variable)}
                    className="rounded-lg border border-green-700/40 px-3 py-2 text-left"
                  >
                    <span className="block text-[10px] uppercase tracking-wide text-slate-500">{label}</span>
                    <span className="mt-1 block truncate text-sm font-medium text-green-300">{value}</span>
                    {control === "period" ? (
                      <select
                        value={eventTimePeriod || (event ? getEventPeriod(event.startDate) : "")}
                        onChange={(selection) => setEventTimePeriod(selection.target.value as EventPeriod)}
                        onClick={(selection) => selection.stopPropagation()}
                        className="mt-2 w-full text-xs"
                      >
                        <option value="Asubuhi">Asubuhi</option>
                        <option value="Mchana">Mchana</option>
                        <option value="Jioni">Jioni</option>
                        <option value="Usiku">Usiku</option>
                      </select>
                    ) : control === "ending-period" ? (
                      <select
                        value={endingTimePeriod || getEventPeriod(event?.endDate || event?.startDate)}
                        onChange={(selection) => setEndingTimePeriod(selection.target.value as EventPeriod)}
                        onClick={(selection) => selection.stopPropagation()}
                        className="mt-2 w-full text-xs"
                      >
                        <option value="Asubuhi">Asubuhi</option>
                        <option value="Mchana">Mchana</option>
                        <option value="Jioni">Jioni</option>
                        <option value="Usiku">Usiku</option>
                      </select>
                    ) : (
                      <span className="mt-1 block font-mono text-[10px] text-slate-500">{variable}</span>
                    )}
                  </button>
                ))}
              </div>
            )}
            {(channel === "WHATSAPP" || channel === "BOTH") && (
              <div className="rounded-xl border border-green-700/40 bg-[#071611] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-green-400">WhatsApp recipient preview</p>
                  {previewGuest && (
                    <p className="text-xs text-slate-500">
                      {previewGuest.firstName} {previewGuest.lastName}
                    </p>
                  )}
                </div>
                <div className="mx-auto max-w-sm rounded-lg bg-[#1f2c27] border border-white/5 p-3 shadow-lg">
                  {whatsappHeaderImage && previewGuest?.cardUrl && (
                    <img
                      src={previewGuest.cardUrl}
                      alt={`Invitation card for ${previewGuest.firstName} ${previewGuest.lastName}`}
                      className="mb-3 max-h-64 w-full rounded-md object-contain"
                    />
                  )}
                  <p className="whitespace-pre-line text-sm leading-relaxed text-slate-100">
                    {activeWhatsappTemplateBody
                      .replace(/\{var1\}|\{\{var1\}\}/gi, whatsappPersonalisation)
                      .replace(/\{mgeni\}/gi, previewName)
                      .replace(/\{tukio\}/gi, event?.name || "Event")
                      .replace(/\{tarehe\}/gi, eventDateLabel)
                      .replace(/\{mda\}/gi, `${startingTimeLabel} mpaka ${endingTimeLabel}`)
                      .replace(/\{starting\}/gi, startingTimeLabel)
                      .replace(/\{Ending\}/gi, endingTimeLabel)}
                  </p>
                  <div className="mt-2 space-y-1.5">
                    {activeWhatsappTemplateButtons.map((button: string) => (
                      <div key={button} className="rounded-md border-t border-white/10 py-1.5 text-center text-xs font-medium text-[#53BDEB]">
                        {button}
                      </div>
                    ))}
                  </div>
                  <div className="mt-1 flex justify-end text-[10px] text-slate-400">08:25 ✓✓</div>
                </div>
                <p className="text-xs text-slate-500">
                  Template header and buttons are sent only as configured by NextSMS. This preview shows the personalised placeholder value only.
                </p>
                {whatsappTestResult?.message && (
                  <p className="text-xs text-green-400">
                    NextSMS test response: {whatsappTestResult.message}
                  </p>
                )}
              </div>
            )}

            {/* Variables quick-insert */}
            <div className="flex gap-2 flex-wrap">
              {[
                ...(activeWhatsappTemplate === "Mwaliko i"
                  ? [
                      ["{mgeni}", "Guest"],
                      ["{tukio}", "Event"],
                      ["{tarehe}", "Date"],
                      ["{starting}", "Starting"],
                      ["{Ending}", "Ending"],
                    ] as [string, string][]
                  : []),
                ["{{guest}}", "Guest"],
                ["{{phone}}", "Phone"],
                ["{{ticket}}", "Ticket"],
                ["{{uniqueId}}", "Unique ID"],
                ["{{status}}", "Status"],
              ].map(([variable, label]) => (
                <button key={variable} onClick={() => setMessage((message) => message + variable)}
                  className="px-2 py-1 rounded bg-slate-700 text-xs text-slate-300 font-mono hover:bg-slate-600 transition-colors">
                  {variable} <span className="ml-1 text-slate-400">{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Send result */}
          {sendResult && (
            <div className={`card border ${sendResult.failed === 0 ? "border-green-700/50" : "border-yellow-700/50"} space-y-3`}>
              <div className="flex items-center gap-3">
                {sendResult.failed === 0
                  ? <CheckCircle2 className="w-5 h-5 text-blue-400 shrink-0" />
                  : <XCircle className="w-5 h-5 text-yellow-400 shrink-0" />}
                <div>
                  <p className="text-sm font-semibold text-slate-200">
                    Sent: {sendResult.sent} · Failed: {sendResult.failed}
                  </p>
                  <p className="text-xs text-slate-400">See history for more details</p>
                </div>
              </div>
              <div className="max-h-40 overflow-y-auto space-y-1">
                {sendResult.details.filter((d) => d.status !== "Sent").map((d, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs text-red-400">
                    <XCircle className="w-3.5 h-3.5 shrink-0" />
                    {d.name} ({d.phone}) — {d.status}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Send button */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {(channel === "WHATSAPP" || channel === "BOTH") && (
              <button
                type="button"
                onClick={runWhatsAppAnalysis}
                disabled={resolvedIds.length === 0}
                className="inline-flex min-h-12 items-center justify-center rounded-xl border border-entron-dark-border px-3 py-3 text-sm font-semibold text-slate-300 hover:border-slate-500"
              >
                {whatsappTesting ? "Analyzing..." : "Analyze"}
              </button>
            )}
            <button
              type="button"
              onClick={() => void send("SMS")}
              disabled={sending || !message.trim() || resolvedIds.length === 0}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-blue-500/50 bg-blue-500/10 px-4 py-3 text-sm font-semibold text-blue-400 disabled:opacity-40"
            >
              <Phone className="h-4 w-4" /> Send SMS
            </button>
            <button
              type="button"
              onClick={() => void send("WHATSAPP")}
              disabled={sending || !message.trim() || resolvedIds.length === 0}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-green-500/50 bg-green-500/10 px-4 py-3 text-sm font-semibold text-green-400 disabled:opacity-40"
            >
              <MessageSquare className="h-4 w-4" /> Send WhatsApp
            </button>
            <button
              type="button"
              onClick={() => void send("BOTH")}
              disabled={sending || !message.trim() || resolvedIds.length === 0}
              className="btn-primary min-h-12"
            >
              <Send className="h-4 w-4" /> Send Both
            </button>
          </div>
          </div>
        </div>
      )}

      {/* ── HISTORY ── */}
      {tab === "history" && (
        <div className="card space-y-3">
          <h2 className="font-semibold text-slate-200">Message History ({history.length})</h2>
          {history.length === 0 ? (
            <div className="text-center py-10 text-slate-500">
              <MessageSquare className="w-8 h-8 mx-auto mb-2" />
              <p className="text-sm">No messages sent yet</p>
            </div>
          ) : (
            <div className="space-y-2 max-h-[32rem] overflow-y-auto">
              {history.map((msg) => (
                <div key={msg.id} className="flex items-start gap-3 p-3 rounded-xl bg-slate-800/60 border border-entron-dark-border">
                  <div className="mt-0.5 shrink-0">
                    {MSG_STATUS_ICON[msg.status] ?? <Clock className="w-4 h-4 text-slate-400" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="text-xs text-slate-400 font-mono">{msg.phone}</span>
                      <span className={`badge text-xs ${msg.channel === "WHATSAPP" ? "badge-green" : "badge-blue"}`}>
                        {msg.channel === "WHATSAPP" ? "WhatsApp" : "SMS"}
                      </span>
                      <span className={`badge text-xs ${msg.status === "SENT" ? "badge-green" : msg.status === "FAILED" ? "badge-red" : "badge-yellow"}`}>
                        {msg.status === "SENT" ? "Sent" : msg.status === "FAILED" ? "Failed" : "Pending"}
                      </span>
                    </div>
                    <p className="text-sm text-slate-300 line-clamp-2">{msg.body}</p>
                    <div className="flex items-center gap-3 mt-1 text-xs text-slate-500">
                      <span>{msg.sender?.name}</span>
                      <span>·</span>
                      <span>{new Date(msg.createdAt).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" })}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
