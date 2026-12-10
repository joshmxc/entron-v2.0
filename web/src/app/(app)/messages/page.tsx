"use client";
import { useEffect, useState, useMemo } from "react";
import useSWR from "swr";
import {
  Send, MessageSquare, Phone, CheckCircle2, XCircle,
  Clock, Search, Users, User, Loader2, Download, ChevronLeft, ChevronRight, ShieldCheck,
} from "lucide-react";
import api from "@/lib/api";
import { cn } from "@/lib/utils";
import IPhonePreview from "@/components/messages/IPhonePreview";

const fetcher = (url: string) => api.get(url).then((r) => r.data);

type Channel = "WHATSAPP" | "SMS" | "BOTH";
type GuestType = "SINGLE" | "DOUBLE" | "FAMILY" | "VIP";

interface Event { id: string; name: string; startDate?: string; endDate?: string }
interface Guest {
  id: string;
  firstName: string;
  lastName: string;
  phone?: string;
  guestType: GuestType;
  eventId: string;
  cardUrl?: string;
  uniqueCode?: string;
  isCheckedIn?: boolean;
  admissionsUsed?: number;
  tableNumber?: string | null;
  sentSms?: boolean;
  sentWhatsapp?: boolean;
}
interface Message { id: string; phone: string; body: string; channel: string; status: string; createdAt: string; sender: { name: string } }

const TYPE_LABEL: Record<GuestType, string> = { SINGLE: "Single", DOUBLE: "Double", FAMILY: "Family", VIP: "VIP" };
const TYPE_COLOR: Record<GuestType, string> = { SINGLE: "badge-blue", DOUBLE: "badge-purple", FAMILY: "badge-green", VIP: "badge-yellow" };

type EventPeriod = "Asubuhi" | "Mchana" | "Jioni" | "Usiku";

function getEventPeriod(startDate?: string): EventPeriod {
  if (!startDate) return "Jioni";
  const hour = new Date(startDate).getHours();
  if (hour >= 5 && hour < 12) return "Asubuhi";
  if (hour >= 12 && hour < 16) return "Mchana";
  if (hour >= 16 && hour < 20) return "Jioni";
  return "Usiku";
}

const CHANNEL_OPTIONS: { value: Channel; label: string; icon: React.ReactNode; color: string }[] = [
  { value: "SMS",      label: "SMS",            icon: <Phone className="w-4 h-4" />,         color: "border-blue-500 bg-blue-500/10 text-blue-400" },
  { value: "WHATSAPP", label: "WhatsApp",       icon: <MessageSquare className="w-4 h-4" />, color: "border-green-500 bg-blue-500/10 text-blue-400" },
  { value: "BOTH",     label: "SMS + WhatsApp", icon: <Send className="w-4 h-4" />,          color: "border-purple-500 bg-purple-500/10 text-purple-400" },
];

const MSG_STATUS_ICON: Record<string, React.ReactNode> = {
  SENT:    <CheckCircle2 className="w-4 h-4 text-blue-400" />,
  FAILED:  <XCircle className="w-4 h-4 text-red-400" />,
  PENDING: <Clock className="w-4 h-4 text-yellow-400" />,
};

export default function MessagesPage() {
  const { data: eventsData } = useSWR("/events", fetcher);
  const events: Event[] = eventsData?.data ?? [];

  const [selectedEventId, setSelectedEventId] = useState<string>("");
  const eventId = selectedEventId || events[0]?.id || "";

  const { data: guestsData } = useSWR(eventId ? `/events/${eventId}/messages/guests` : null, fetcher);
  const [historyPage, setHistoryPage] = useState(1);
  const [historySearch, setHistorySearch] = useState("");
  const [historyChannel, setHistoryChannel] = useState("ALL");
  const [historyStatus, setHistoryStatus] = useState("ALL");
  const { data: historyData, mutate: mutateHistory } = useSWR(
    eventId ? `/events/${eventId}/messages?page=${historyPage}&pageSize=50` : null,
    fetcher
  );
  const { data: balanceData } = useSWR(eventId ? `/events/${eventId}/messages/balance` : null, fetcher);
  const { data: smsStatusData } = useSWR("/sms/status", fetcher);

  const guests: Guest[] = guestsData?.data ?? [];
  const history: Message[] = historyData?.data ?? [];
  const smsBalance = balanceData?.data ?? null;
  const smsStatus = smsStatusData?.data ?? null;
  const senderIds: string[] = smsStatus?.senderIds?.length
    ? smsStatus.senderIds
    : smsStatus?.senderId
      ? [smsStatus.senderId]
      : [];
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

  const [tab, setTab] = useState<"compose" | "history">("compose");
  const [channel, setChannel] = useState<Channel>("SMS");
  const [message, setMessage] = useState("");
  const [recipientMode, setRecipientMode] = useState<"all" | "type" | "select">("all");
  const [selectedTypes, setSelectedTypes] = useState<Set<GuestType>>(new Set());
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [sending, setSending] = useState(false);
  const [analysisVisible, setAnalysisVisible] = useState(true);
  const [sendResult, setSendResult] = useState<{ sent: number; failed: number } | null>(null);
  const [whatsappTestResult, setWhatsappTestResult] = useState<{ message: string } | null>(null);
  const [whatsappTestError, setWhatsappTestError] = useState("");
  const [whatsappTesting, setWhatsappTesting] = useState(false);
  const [senderId, setSenderId] = useState("");
  const activeSenderId = senderId || smsStatus?.senderId || senderIds[0] || "";
  const [whatsappAccount, setWhatsappAccount] = useState("");
  const [whatsappTemplate, setWhatsappTemplate] = useState("");
  const [whatsappHeaderImage, setWhatsappHeaderImage] = useState(smsStatus?.whatsappHeaderImage ?? true);
  const [scheduleDate, setScheduleDate] = useState("");
  const [scheduleTime, setScheduleTime] = useState("");
  const [eventTimePeriod, setEventTimePeriod] = useState<EventPeriod | "">("");
  const [endingTimePeriod, setEndingTimePeriod] = useState<EventPeriod | "">("");
  const [previewGuestId, setPreviewGuestId] = useState("");
  const [confirmChannel, setConfirmChannel] = useState<Channel | null>(null);
  const [resendingId, setResendingId] = useState("");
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
  const selectedEvent = events.find((item) => item.id === eventId);
  const eventDateLabel = selectedEvent?.startDate
    ? new Date(selectedEvent.startDate).toLocaleDateString("en-GB", { dateStyle: "long" })
    : "Event date";
  const eventTimeLabel = selectedEvent?.startDate
    ? `Saa ${new Date(selectedEvent.startDate).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })} ${eventTimePeriod || getEventPeriod(selectedEvent.startDate)}`
    : `Saa Event time${eventTimePeriod ? ` ${eventTimePeriod}` : ""}`;
  const startingTimeLabel = selectedEvent?.startDate
    ? `Saa ${new Date(selectedEvent.startDate).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })} ${eventTimePeriod || getEventPeriod(selectedEvent.startDate)}`
    : `Saa Starting time${eventTimePeriod ? ` ${eventTimePeriod}` : ""}`;
  const endingTimeLabel = selectedEvent?.endDate
    ? `Saa ${new Date(selectedEvent.endDate).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })} ${endingTimePeriod || getEventPeriod(selectedEvent.endDate)}`
    : selectedEvent?.startDate
      ? `Saa ${new Date(selectedEvent.startDate).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })} ${endingTimePeriod || getEventPeriod(selectedEvent.startDate)}`
      : `Saa Ending time${endingTimePeriod ? ` ${endingTimePeriod}` : ""}`;
  const encodingUnicode = /[^\\x00-\\x7F]/.test(message);
  const charactersPerSms = encodingUnicode ? 70 : 160;
  const smsPages = Math.ceil(message.length / charactersPerSms) || 1;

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

  const runWhatsAppAnalysis = async () => {
    setAnalysisVisible(true);
    const phone = previewGuest?.phone;
    if (!phone) {
      setWhatsappTestError("Select a recipient with a valid phone number before analyzing.");
      return;
    }
    setWhatsappTesting(true);
    setWhatsappTestResult(null);
    setWhatsappTestError("");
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
        eventTimePeriod: eventTimePeriod || (selectedEvent ? getEventPeriod(selectedEvent.startDate) : undefined),
        endingTimePeriod: endingTimePeriod || (selectedEvent?.endDate ? getEventPeriod(selectedEvent.endDate) : undefined),
      });
      setWhatsappTestResult(res.data.data);
    } catch (caught) {
      const error = (caught as { response?: { data?: { error?: string } } })?.response?.data?.error;
      setWhatsappTestError(error || "Could not analyze the WhatsApp template.");
    } finally {
      setWhatsappTesting(false);
    }
  };

  const filtered = useMemo(() => availableGuests.filter((g) => {
    const q = search.toLowerCase();
    return !q || `${g.firstName} ${g.lastName} ${g.phone ?? ""}`.toLowerCase().includes(q);
  }), [availableGuests, search]);

  const resolvedIds = useMemo(() => {
    if (recipientMode === "all") return availableGuests.map((g) => g.id);
    if (recipientMode === "type") return availableGuests.filter((g) => selectedTypes.has(g.guestType)).map((g) => g.id);
    return Array.from(selectedIds).filter((id) => availableGuests.some((guest) => guest.id === id));
  }, [recipientMode, availableGuests, selectedTypes, selectedIds]);

  const previewRecipients = availableGuests.filter((guest) => resolvedIds.includes(guest.id));
  const previewGuest = previewRecipients.find((guest) => guest.id === previewGuestId)
    || previewRecipients[0]
    || undefined;
  const previewRecipientIndex = previewGuest
    ? Math.max(0, previewRecipients.findIndex((guest) => guest.id === previewGuest.id))
    : 0;
  const showPreviousRecipient = () => {
    if (previewRecipients.length < 2) return;
    const nextIndex = (previewRecipientIndex - 1 + previewRecipients.length) % previewRecipients.length;
    setPreviewGuestId(previewRecipients[nextIndex].id);
  };
  const showNextRecipient = () => {
    if (previewRecipients.length < 2) return;
    const nextIndex = (previewRecipientIndex + 1) % previewRecipients.length;
    setPreviewGuestId(previewRecipients[nextIndex].id);
  };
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
  const whatsappTemplatePreview = (() => {
    if (!message.trim()) {
      if (activeWhatsappTemplateBody) {
        return activeWhatsappTemplateBody
          .replace(/\{var1\}|\{\{var1\}\}/gi, previewName)
          .replace(/\{mgeni\}/gi, previewName)
          .replace(/\{tukio\}/gi, selectedEvent?.name || "Event")
          .replace(/\{tarehe\}/gi, selectedEvent?.startDate
            ? new Date(selectedEvent.startDate).toLocaleDateString("en-GB", { dateStyle: "long" })
            : scheduleDate || "Event date")
          .replace(/\{mda\}/gi, `${startingTimeLabel} mpaka ${endingTimeLabel}`)
          .replace(/\{starting\}/gi, startingTimeLabel)
          .replace(/\{Ending\}/gi, endingTimeLabel);
      }
      return "Your WhatsApp template preview appears here.";
    }
    if (whatsappTestResult?.message) {
      return whatsappTestResult.message
        .replace(/\{var1\}|\{\{var1\}\}/gi, whatsappPersonalisation);
    }
    if (activeWhatsappTemplateBody) {
      return activeWhatsappTemplateBody
        .replace(/\{var1\}|\{\{var1\}\}/gi, whatsappPersonalisation)
        .replace(/\{mgeni\}/gi, previewName)
        .replace(/\{tukio\}/gi, selectedEvent?.name || "Event")
        .replace(/\{tarehe\}/gi, selectedEvent?.startDate
          ? new Date(selectedEvent.startDate).toLocaleDateString("en-GB", { dateStyle: "long" })
          : scheduleDate || "Event date")
        .replace(/\{mda\}/gi, `${startingTimeLabel} mpaka ${endingTimeLabel}`)
        .replace(/\{starting\}/gi, startingTimeLabel)
        .replace(/\{Ending\}/gi, endingTimeLabel);
    }
    if (activeWhatsappTemplate.toLowerCase().includes("wedding")) {
      return `Habari ${whatsappPersonalisation},\nTafadhali thibitisha kama utahudhuria kwa kuchagua mojawapo ya chaguo hapa chini`;
    }
    return whatsappPersonalisation;
  })();
  const toggleType = (t: GuestType) => setSelectedTypes((s) => { const n = new Set(s); n.has(t) ? n.delete(t) : n.add(t); return n; });
  const toggleGuest = (id: string) => setSelectedIds((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const filteredHistory = history.filter((message) => {
    const matchesSearch = !historySearch
      || `${message.phone} ${message.body} ${message.sender?.name ?? ""}`
        .toLowerCase()
        .includes(historySearch.toLowerCase());
    const matchesChannel = historyChannel === "ALL" || message.channel === historyChannel;
    const matchesStatus = historyStatus === "ALL" || message.status === historyStatus;
    return matchesSearch && matchesChannel && matchesStatus;
  });

  const send = async (selectedChannel: Channel = channel) => {
    if (!message.trim() || !eventId) return;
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
        eventTimePeriod: eventTimePeriod || (selectedEvent ? getEventPeriod(selectedEvent.startDate) : undefined),
        endingTimePeriod: endingTimePeriod || (selectedEvent?.endDate ? getEventPeriod(selectedEvent.endDate) : undefined),
      });
      setSendResult(res.data.data);
      await mutateHistory();
      setMessage("");
    } finally {
      setSending(false);
    }
  };

  const requestSend = (selectedChannel: Channel) => {
    setConfirmChannel(selectedChannel);
  };

  const resendFailed = async (messageId: string) => {
    setResendingId(messageId);
    try {
      await api.post(`/events/${eventId}/messages/${messageId}/resend`);
      await mutateHistory();
    } finally {
      setResendingId("");
    }
  };

  const exportHistory = () => {
    const filteredHistory = history.filter((message) => {
      const matchesSearch = !historySearch
        || `${message.phone} ${message.body} ${message.sender?.name ?? ""}`
          .toLowerCase()
          .includes(historySearch.toLowerCase());
      const matchesChannel = historyChannel === "ALL" || message.channel === historyChannel;
      const matchesStatus = historyStatus === "ALL" || message.status === historyStatus;
      return matchesSearch && matchesChannel && matchesStatus;
    });
    const rows = [
      ["Phone", "Channel", "Status", "Body", "Sender", "Created"],
      ...filteredHistory.map((message) => [
        message.phone,
        message.channel,
        message.status,
        message.body,
        message.sender?.name ?? "",
        new Date(message.createdAt).toISOString(),
      ]),
    ];
    const csv = rows
      .map((row) => row.map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `entron-message-history-${eventId}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    const handleKeyboard = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter" && tab === "compose" && !confirmChannel) {
        event.preventDefault();
        void requestSend(channel);
      }
    };
    window.addEventListener("keydown", handleKeyboard);
    return () => window.removeEventListener("keydown", handleKeyboard);
  });

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <h1 className="page-title">Messages</h1>
        {smsBalance && (
          <div className="hidden items-center gap-1.5 text-xs text-slate-400 sm:flex">
            <Phone className="w-3.5 h-3.5 text-blue-400" />
            <span>
              SMS Balance: <strong className="text-slate-200">{smsBalance.display}</strong>
              {" · "}
              SMS: <strong className="text-slate-200">{(smsBalance.smsCount ?? 0).toLocaleString()}</strong>
              {" · "}
              WhatsApp: <strong className="text-slate-200">{(smsBalance.whatsappCount ?? 0).toLocaleString()}</strong>
            </span>
          </div>
        )}
      </div>

      {/* Event selector */}
      {events.length > 1 && (
        <div className="flex items-center gap-3">
          <label className="text-sm text-slate-400 shrink-0">Select Event:</label>
          <select value={selectedEventId || eventId} onChange={(e) => setSelectedEventId(e.target.value)} className="flex-1 text-sm">
            {events.map((ev) => <option key={ev.id} value={ev.id}>{ev.name}</option>)}
          </select>
        </div>
      )}

      {/* Tabs */}
      <div className="flex border-b border-entron-dark-border">
        {([["compose", "Compose", <Send key="s" className="w-4 h-4" />], ["history", "History", <MessageSquare key="m" className="w-4 h-4" />]] as [string, string, React.ReactNode][]).map(([key, label, icon]) => (
          <button key={key} onClick={() => setTab(key as typeof tab)}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors ${tab === key ? "border-entron-blue text-entron-blue" : "border-transparent text-slate-400 hover:text-slate-200"}`}>
            {icon}{label}
          </button>
        ))}
      </div>

      {/* ── COMPOSE ── */}
      {tab === "compose" && (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_330px]">
          <div className="min-w-0 space-y-4">
          {/* Channel */}
          <div className="card space-y-3">
            <h2 className="text-sm font-semibold text-slate-200">Send via</h2>
            <div className="grid grid-cols-3 gap-3">
              {CHANNEL_OPTIONS.map(({ value, label, icon, color }) => (
                <button key={value} onClick={() => setChannel(value)}
                  className={`flex flex-col items-center gap-2 p-3 rounded-xl border-2 transition-all ${channel === value ? color : "border-entron-dark-border text-slate-400 hover:border-slate-500"}`}>
                  {icon}
                  <span className="text-xs font-medium text-center leading-tight">{label}</span>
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
                              ? "border-green-500 bg-green-500/10 shadow-[0_0_0_1px_rgba(34,197,94,.25)]"
                              : "border-entron-dark-border bg-slate-950/20 hover:border-slate-500"
                          }`}
                        >
                          <span className="block truncate text-sm font-semibold text-slate-200">{template.name}</span>
                          {template.name === "Mwaliko i" && (
                            <span className="mt-1 block text-[11px] leading-tight text-slate-400">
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
          </div>

          {/* Recipients */}
          <div className="card space-y-3">
            <h2 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
              <Users className="w-4 h-4 text-entron-blue" /> Recipients
            </h2>
            <div className="flex gap-2 flex-wrap">
              {([["all", `All (${availableGuests.length})`], ["type", "By Type"], ["select", "Pick"]] as [string, string][]).map(([mode, label]) => (
                <button key={mode} onClick={() => setRecipientMode(mode as typeof recipientMode)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${recipientMode === mode ? "border-entron-blue bg-entron-blue/10 text-entron-blue" : "border-entron-dark-border text-slate-400"}`}>
                  {label}
                </button>
              ))}
            </div>

            {recipientMode === "type" && (
              <div className="flex flex-wrap gap-2">
                {(["SINGLE", "DOUBLE", "FAMILY", "VIP"] as GuestType[]).map((type) => {
                  const count = availableGuests.filter((g) => g.guestType === type).length;
                  return (
                    <button key={type} onClick={() => toggleType(type)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-all ${selectedTypes.has(type) ? "border-entron-blue bg-entron-blue/10 text-entron-blue" : "border-entron-dark-border text-slate-400"}`}>
                      {TYPE_LABEL[type]} ({count})
                    </button>
                  );
                })}
              </div>
            )}

            {recipientMode === "select" && (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search..." className="w-full pl-9 text-sm" />
                </div>
                <div className="max-h-48 overflow-y-auto space-y-1">
                  {filtered.map((g) => (
                    <label key={g.id} className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-slate-700/40 cursor-pointer">
                      <input type="checkbox" checked={selectedIds.has(g.id)} onChange={() => toggleGuest(g.id)} className="accent-entron-blue" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-slate-200 truncate">{g.firstName} {g.lastName}</p>
                        {g.phone ? <p className="text-xs text-slate-500">{g.phone}</p> : <p className="text-xs text-red-400">No phone</p>}
                      </div>
                      <span className={`badge text-xs ${TYPE_COLOR[g.guestType]}`}>{TYPE_LABEL[g.guestType]}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <p className="text-xs text-slate-400 flex items-center gap-1.5">
              <User className="w-3.5 h-3.5" />
              <strong className="text-slate-200">{resolvedIds.length}</strong> will receive
            </p>
          </div>

          {/* Message */}
          <div className="card space-y-3">
            <h2 className="text-sm font-semibold text-slate-200">
              {channel === "WHATSAPP" || channel === "BOTH" ? "Template Personalisation" : "Message"}
            </h2>
            <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={4} className="text-sm w-full"
              placeholder={channel === "WHATSAPP" || channel === "BOTH"
                ? "Enter the value for {var1}, for example {{name}}"
                : "Write your message...\n\nUse {{name}} for guest name"} />
            {activeWhatsappTemplate === "Mwaliko i" && (
              <div className="grid grid-cols-1 gap-2 rounded-xl border border-green-700/40 bg-[#071611] p-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setMessage((value) => value + "{tukio}")}
                  className="rounded-lg border border-green-700/40 px-3 py-2 text-left"
                >
                  <span className="block text-[10px] uppercase tracking-wide text-slate-500">Event Name</span>
                  <span className="mt-1 block truncate text-sm font-medium text-green-300">{selectedEvent?.name || "Event"}</span>
                  <span className="mt-1 block font-mono text-[10px] text-slate-500">{`{tukio}`}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMessage((value) => value + "{tarehe}")}
                  className="rounded-lg border border-green-700/40 px-3 py-2 text-left"
                >
                  <span className="block text-[10px] uppercase tracking-wide text-slate-500">Date of Event</span>
                  <span className="mt-1 block text-sm font-medium text-green-300">{eventDateLabel}</span>
                  <span className="mt-1 block font-mono text-[10px] text-slate-500">{`{tarehe}`}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMessage((value) => value + "{starting}")}
                  className="rounded-lg border border-green-700/40 px-3 py-2 text-left"
                >
                  <span className="block text-[10px] uppercase tracking-wide text-slate-500">Starting Time</span>
                  <span className="mt-1 block text-sm font-medium text-green-300">{startingTimeLabel}</span>
                  <select
                    value={eventTimePeriod || (selectedEvent ? getEventPeriod(selectedEvent.startDate) : "")}
                    onChange={(event) => setEventTimePeriod(event.target.value as EventPeriod)}
                    onClick={(event) => event.stopPropagation()}
                    className="mt-2 w-full text-xs"
                  >
                    <option value="Asubuhi">Asubuhi</option>
                    <option value="Mchana">Mchana</option>
                    <option value="Jioni">Jioni</option>
                    <option value="Usiku">Usiku</option>
                  </select>
                </button>
                <button
                  type="button"
                  onClick={() => setMessage((value) => value + "{Ending}")}
                  className="rounded-lg border border-green-700/40 px-3 py-2 text-left"
                >
                  <span className="block text-[10px] uppercase tracking-wide text-slate-500">Ending Time</span>
                  <span className="mt-1 block text-sm font-medium text-green-300">{endingTimeLabel}</span>
                  <select
                    value={endingTimePeriod || getEventPeriod(selectedEvent?.endDate || selectedEvent?.startDate)}
                    onChange={(event) => setEndingTimePeriod(event.target.value as EventPeriod)}
                    onClick={(event) => event.stopPropagation()}
                    className="mt-2 w-full text-xs"
                  >
                    <option value="Asubuhi">Asubuhi</option>
                    <option value="Mchana">Mchana</option>
                    <option value="Jioni">Jioni</option>
                    <option value="Usiku">Usiku</option>
                  </select>
                </button>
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
                      .replace(/\{tukio\}/gi, selectedEvent?.name || "Event")
                      .replace(/\{tarehe\}/gi, selectedEvent?.startDate
                        ? new Date(selectedEvent.startDate).toLocaleDateString("en-GB", { dateStyle: "long" })
                        : scheduleDate || "Event date")
                      .replace(/\{mda\}/gi, `${startingTimeLabel} mpaka ${endingTimeLabel}`)
                      .replace(/\{starting\}/gi, startingTimeLabel)
                      .replace(/\{Ending\}/gi, endingTimeLabel)}
                  </p>
                  {activeWhatsappTemplateButtons.length > 0 && (
                    <div className="mt-2 space-y-1.5">
                      {activeWhatsappTemplateButtons.map((button: string) => (
                        <div key={button} className="rounded-md border-t border-white/10 py-1.5 text-center text-xs font-medium text-[#53BDEB]">
                          {button}
                        </div>
                      ))}
                    </div>
                  )}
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
                {whatsappTestError && (
                  <p className="text-xs text-red-400">
                    {whatsappTestError}
                  </p>
                )}
              </div>
            )}
            <div className="flex items-center justify-between text-xs text-slate-500">
              <div className="flex flex-wrap gap-2">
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
                    className="px-2 py-1 rounded bg-slate-700 text-xs text-slate-300 hover:bg-slate-600 transition-colors">
                    <span className="font-mono text-blue-300">{variable}</span>
                    <span className="ml-1 text-slate-400">{label}</span>
                  </button>
                ))}
              </div>
              <span>
                {message.length} chars
                {(channel === "SMS" || channel === "BOTH") && (
                  ` · ${encodingUnicode ? "Unicode" : "GSM"} · SMS: ${smsPages} ${smsPages === 1 ? "page" : "pages"}`
                )}
              </span>
            </div>
          </div>

          {/* Result */}
          {sendResult && (
            <div className={cn("card border", sendResult.failed === 0 ? "border-green-700/50" : "border-yellow-700/50")}>
              <div className="flex items-center gap-3">
                {sendResult.failed === 0 ? <CheckCircle2 className="w-5 h-5 text-blue-400" /> : <XCircle className="w-5 h-5 text-yellow-400" />}
                <p className="text-sm font-semibold text-slate-200">
                  Sent: {sendResult.sent} · Failed: {sendResult.failed}
                </p>
              </div>
            </div>
          )}

          <div className="card grid gap-3 sm:grid-cols-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Recipients</p>
              <p className="mt-1 text-lg font-bold text-slate-100">{resolvedIds.length}</p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Estimated SMS</p>
              <p className="mt-1 text-lg font-bold text-blue-400">
                {(channel === "WHATSAPP" ? 0 : resolvedIds.length * smsPages).toLocaleString()}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Estimated WhatsApp</p>
              <p className="mt-1 text-lg font-bold text-green-400">
                {(channel === "SMS" ? 0 : resolvedIds.length).toLocaleString()}
              </p>
            </div>
          </div>

          {/* Send button */}
          {(channel === "WHATSAPP" || channel === "BOTH") && (
            <button
              type="button"
              onClick={runWhatsAppAnalysis}
              disabled={resolvedIds.length === 0}
              className="w-full rounded-lg border border-entron-dark-border py-2.5 text-sm font-medium text-slate-300 hover:border-slate-500"
            >
              {whatsappTesting ? "Analyzing..." : "Analyze"}
            </button>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => requestSend("SMS")}
              disabled={sending || !message.trim() || resolvedIds.length === 0}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-blue-500/50 bg-blue-500/10 px-4 py-3 text-sm font-semibold text-blue-400 disabled:opacity-40"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Phone className="h-4 w-4" />}
              Send SMS
            </button>
            <button
              type="button"
              onClick={() => requestSend("WHATSAPP")}
              disabled={sending || !message.trim() || resolvedIds.length === 0}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-green-500/50 bg-green-500/10 px-4 py-3 text-sm font-semibold text-green-400 disabled:opacity-40"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageSquare className="h-4 w-4" />}
              Send WhatsApp
            </button>
            <button
              type="button"
              onClick={() => requestSend("BOTH")}
              disabled={sending || !message.trim() || resolvedIds.length === 0}
              className="btn-primary min-h-12"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Send Both
            </button>
          </div>
          </div>

          <IPhonePreview
            channel={channel}
            senderId={activeSenderId || "Entroncards"}
            whatsappAccount={activeWhatsappAccount || "Entron cards"}
            recipientName={previewGuest ? `${previewGuest.firstName} ${previewGuest.lastName}`.trim() : "Recipient"}
            phone={previewGuest?.phone ?? ""}
            uniqueCode={previewGuest?.uniqueCode}
            message={message}
            personalizedMessage={whatsappPersonalisation}
            templatePreview={whatsappTemplatePreview}
            cardUrl={previewGuest?.cardUrl}
            showHeaderImage={whatsappHeaderImage}
            templateButtons={activeWhatsappTemplateButtons}
            recipientIndex={previewRecipientIndex}
            recipientCount={previewRecipients.length}
            onPreviousRecipient={showPreviousRecipient}
            onNextRecipient={showNextRecipient}
          />
        </div>
      )}

      {confirmChannel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl border border-entron-dark-border bg-entron-dark-card p-5 shadow-2xl">
            <div className="mb-4 flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-entron-blue" />
              <div>
                <h3 className="text-base font-semibold text-slate-100">Confirm message delivery</h3>
                <p className="mt-1 text-sm text-slate-400">
                  Send {confirmChannel === "BOTH" ? "SMS and WhatsApp" : confirmChannel} to {resolvedIds.length} recipient{resolvedIds.length === 1 ? "" : "s"}?
                </p>
              </div>
            </div>
            {scheduleDate && scheduleTime && (
              <p className="mb-4 rounded-lg border border-entron-dark-border bg-slate-900/50 px-3 py-2 text-xs text-slate-300">
                Scheduled for {scheduleDate} at {scheduleTime} EAT
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmChannel(null)} className="btn-secondary">Cancel</button>
              <button
                type="button"
                disabled={sending}
                onClick={async () => {
                  const selectedChannel = confirmChannel;
                  setConfirmChannel(null);
                  await send(selectedChannel);
                }}
                className="btn-primary"
              >
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Confirm & Send
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── HISTORY ── */}
      {tab === "history" && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            {[
              ["Total", historyData?.total ?? history.length, "text-slate-100"],
              ["Sent", history.filter((item) => item.status === "SENT").length, "text-green-400"],
              ["Failed", history.filter((item) => item.status === "FAILED").length, "text-red-400"],
              ["Pending", history.filter((item) => item.status === "PENDING").length, "text-yellow-400"],
            ].map(([label, count, color]) => (
              <div key={String(label)} className="card">
                <p className="text-xs text-slate-500">{label}</p>
                <p className={`mt-1 text-2xl font-bold ${color}`}>{Number(count).toLocaleString()}</p>
              </div>
            ))}
          </div>

          <div className="card space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-semibold text-slate-200">Message History</h2>
              <button type="button" onClick={exportHistory} className="btn-secondary inline-flex items-center gap-2 text-xs">
                <Download className="h-4 w-4" /> Export CSV
              </button>
            </div>
            <div className="grid gap-2 md:grid-cols-[minmax(180px,1fr)_150px_150px]">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input value={historySearch} onChange={(event) => setHistorySearch(event.target.value)} placeholder="Search phone, sender or message" className="w-full pl-9 text-sm" />
              </div>
              <select value={historyChannel} onChange={(event) => setHistoryChannel(event.target.value)} className="text-sm">
                <option value="ALL">All channels</option>
                <option value="SMS">SMS</option>
                <option value="WHATSAPP">WhatsApp</option>
              </select>
              <select value={historyStatus} onChange={(event) => setHistoryStatus(event.target.value)} className="text-sm">
                <option value="ALL">All statuses</option>
                <option value="SENT">Sent</option>
                <option value="FAILED">Failed</option>
                <option value="PENDING">Pending</option>
              </select>
            </div>

            {filteredHistory.length === 0 ? (
              <div className="py-10 text-center text-slate-500">
                <MessageSquare className="mx-auto mb-2 h-8 w-8" />
                <p className="text-sm">No matching messages</p>
              </div>
            ) : (
              <div className="max-h-[32rem] space-y-2 overflow-y-auto">
                {filteredHistory.map((msg) => (
                  <div key={msg.id} className="flex items-start gap-3 rounded-xl border border-entron-dark-border bg-slate-800/60 p-3">
                    <div className="mt-0.5 shrink-0">{MSG_STATUS_ICON[msg.status] ?? <Clock className="h-4 w-4 text-slate-400" />}</div>
                    <div className="min-w-0 flex-1">
                      <div className="mb-1 flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-slate-400">{msg.phone}</span>
                        <span className={`badge text-xs ${msg.channel === "WHATSAPP" ? "badge-green" : "badge-blue"}`}>
                          {msg.channel === "WHATSAPP" ? "WhatsApp" : "SMS"}
                        </span>
                        <span className={`badge text-xs ${msg.status === "SENT" ? "badge-green" : msg.status === "FAILED" ? "badge-red" : "badge-yellow"}`}>
                          {msg.status === "SENT" ? "Sent" : msg.status === "FAILED" ? "Failed" : "Pending"}
                        </span>
                      </div>
                      <p className="line-clamp-2 text-sm text-slate-300">{msg.body}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {msg.sender?.name} · {new Date(msg.createdAt).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" })}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col gap-2">
                      {msg.status === "FAILED" && msg.channel === "SMS" && (
                        <button
                          type="button"
                          disabled={resendingId === msg.id}
                          onClick={() => void resendFailed(msg.id)}
                          className="rounded-lg border border-yellow-700/50 px-2 py-1 text-[11px] font-medium text-yellow-400 disabled:opacity-40"
                        >
                          {resendingId === msg.id ? "Retrying..." : "Resend"}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const guest = availableGuests.find((item) => item.phone?.replace(/\D/g, "") === msg.phone.replace(/\D/g, ""));
                          if (!guest) return;
                          setRecipientMode("select");
                          setSelectedIds(new Set([guest.id]));
                          setPreviewGuestId(guest.id);
                          setTab("compose");
                        }}
                        className="rounded-lg border border-entron-dark-border px-2 py-1 text-[11px] text-slate-400"
                      >
                        View recipient
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between border-t border-entron-dark-border pt-3">
              <p className="text-xs text-slate-500">
                Page {historyData?.page ?? historyPage} of {historyData?.totalPages ?? 1}
              </p>
              <div className="flex gap-2">
                <button type="button" disabled={historyPage === 1} onClick={() => setHistoryPage((page) => Math.max(1, page - 1))} className="btn-secondary inline-flex items-center gap-1 text-xs disabled:opacity-40">
                  <ChevronLeft className="h-4 w-4" /> Previous
                </button>
                <button type="button" disabled={historyPage >= (historyData?.totalPages ?? 1)} onClick={() => setHistoryPage((page) => page + 1)} className="btn-secondary inline-flex items-center gap-1 text-xs disabled:opacity-40">
                  Next <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
