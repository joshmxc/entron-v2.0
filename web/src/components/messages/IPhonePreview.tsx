"use client";

import { useState } from "react";
import { ArrowLeft, Battery, Camera, CheckCheck, ChevronLeft, ChevronRight, Mic, Phone, Plus, Signal, Video, Wifi, ZoomIn, ZoomOut } from "lucide-react";

type IPhonePreviewProps = {
  channel: "SMS" | "WHATSAPP" | "BOTH";
  senderId: string;
  whatsappAccount: string;
  recipientName: string;
  phone: string;
  uniqueCode?: string;
  message: string;
  personalizedMessage: string;
  templatePreview: string;
  cardUrl?: string;
  showHeaderImage: boolean;
  templateButtons?: string[];
  recipientIndex?: number;
  recipientCount?: number;
  onPreviousRecipient?: () => void;
  onNextRecipient?: () => void;
};

export default function IPhonePreview({
  channel,
  senderId,
  whatsappAccount,
  recipientName,
  phone,
  uniqueCode,
  message,
  personalizedMessage,
  templatePreview,
  cardUrl,
  showHeaderImage,
  templateButtons = ["Yes, I will attend", "Maybe / Not sure"],
  recipientIndex = 0,
  recipientCount = 0,
  onPreviousRecipient,
  onNextRecipient,
}: IPhonePreviewProps) {
  const isWhatsapp = channel !== "SMS";
  const [zoom, setZoom] = useState(100);
  const statusBarColor = isWhatsapp ? "#101b20" : "#ffffff";
  const statusTextColor = isWhatsapp ? "text-white" : "text-slate-950";

  return (
    <aside className="hidden lg:block">
      <div className="sticky top-20 flex flex-col items-center">
        <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
          iPhone 18 Pro Max preview
        </p>
        <div className="mb-2 flex items-center gap-2">
          <button
            type="button"
            onClick={onPreviousRecipient}
            disabled={!onPreviousRecipient || recipientCount < 2}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-entron-dark-border text-slate-400 disabled:opacity-30"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-24 text-center text-[11px] text-slate-400">
            {recipientCount > 0 ? `${recipientIndex + 1} of ${recipientCount}` : "No recipient"}
          </span>
          <button
            type="button"
            onClick={onNextRecipient}
            disabled={!onNextRecipient || recipientCount < 2}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-entron-dark-border text-slate-400 disabled:opacity-30"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button type="button" onClick={() => setZoom((value) => Math.max(80, value - 10))} className="ml-1 flex h-8 w-8 items-center justify-center rounded-lg border border-entron-dark-border text-slate-400"><ZoomOut className="h-4 w-4" /></button>
          <span className="text-[10px] text-slate-500">{zoom}%</span>
          <button type="button" onClick={() => setZoom((value) => Math.min(100, value + 10))} className="flex h-8 w-8 items-center justify-center rounded-lg border border-entron-dark-border text-slate-400"><ZoomIn className="h-4 w-4" /></button>
        </div>
        <div
          className="relative h-[745px] w-[394px] origin-top rounded-[64px] border-[10px] border-slate-950 bg-slate-950 p-[6px] shadow-2xl"
          style={{ transform: `scale(${zoom / 100})`, marginBottom: `${745 * (zoom / 100 - 1)}px` }}
        >
          <div className="absolute -left-[3px] top-[110px] h-7 w-1 rounded-l-sm bg-slate-800" />
          <div className="absolute -left-[3px] top-[160px] h-14 w-1 rounded-l-sm bg-slate-800" />
          <div className="absolute -left-[3px] top-[228px] h-14 w-1 rounded-l-sm bg-slate-800" />
          <div className="absolute -right-[3px] top-[180px] h-20 w-1 rounded-r-sm bg-slate-800" />
          <div className="absolute left-1/2 top-[11px] z-30 h-8 w-[112px] -translate-x-1/2 rounded-full bg-black">
            <div className="absolute right-3 top-2 h-2 w-2 rounded-full bg-zinc-900 ring-1 ring-zinc-800" />
          </div>

          <div className="relative h-full overflow-hidden rounded-[50px]">
            {channel === "SMS" ? (
              <div className="absolute inset-0 flex flex-col bg-white">
                <div className={`flex h-[54px] items-end justify-between px-9 pb-2 ${statusTextColor}`}>
                  <span className="text-[15px] font-semibold">9:41</span>
                  <div className="flex items-center gap-[6px]">
                    <Signal className="h-3.5 w-3.5" />
                    <Wifi className="h-3.5 w-3.5" />
                    <Battery className="h-3.5 w-3.5" />
                  </div>
                </div>
                <div className="flex h-[72px] items-center justify-center border-b border-zinc-200 bg-zinc-100/95">
                  <div className="text-center">
                    <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-slate-300 text-sm font-bold text-slate-700">
                      {(senderId[0] ?? "E").toUpperCase()}
                    </div>
                    <p className="mt-1 text-[12px] font-semibold text-slate-950">{senderId || "Entroncards"}</p>
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto bg-white px-3 py-4">
                  <p className="mb-4 text-center text-[11px] text-slate-400">Today 9:41</p>
                  <div className="ml-auto max-w-[72%] rounded-[19px] rounded-br-[6px] bg-[#0A7CFF] px-3.5 py-2 text-[15.5px] leading-snug text-white">
                    {message.trim() ? personalizedMessage : "Your SMS message preview appears here."}
                  </div>
                  <p className="mr-1 mt-1 text-right text-[11px] text-slate-400">Delivered</p>
                </div>
                <div className="flex h-[62px] shrink-0 items-end gap-2 bg-zinc-100/95 px-3 pb-3">
                  <button className="mb-0.5 flex h-8 w-8 items-center justify-center rounded-full bg-[#0A7CFF] text-white">
                    <Plus className="h-[18px] w-[18px]" />
                  </button>
                  <div className="mb-0.5 h-9 min-w-0 flex-1 rounded-[18px] border border-zinc-300 px-3 py-[6px] text-[15px] text-slate-400">iMessage</div>
                  <Camera className="mb-1 h-5 w-5 text-slate-500" />
                </div>
              </div>
            ) : (
              <div className="absolute inset-0 flex flex-col bg-[#0B141A] text-white">
                <div className="flex h-[54px] items-end justify-between px-8 pb-2" style={{ backgroundColor: statusBarColor }}>
                  <span className="text-[12px] font-semibold">22:19</span>
                  <div className="flex items-center gap-1.5">
                    <Signal className="h-3.5 w-3.5" />
                    <Wifi className="h-3.5 w-3.5" />
                    <Battery className="h-3.5 w-3.5" />
                  </div>
                </div>
                <div className="flex h-[74px] items-center border-b border-slate-700/60 bg-[#202C33] px-3">
                  <ArrowLeft className="mr-1 h-5 w-5 text-[#53BDEB]" />
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#00A884] text-sm font-bold text-white">
                    {(whatsappAccount.trim()[0] ?? "E").toUpperCase()}
                  </div>
                  <div className="ml-2 min-w-0 flex-1">
                    <p className="truncate text-[14px] font-bold">{whatsappAccount || "Entron cards"}</p>
                    <p className="text-[10px] text-slate-300">{uniqueCode ? `Unique ID: ${uniqueCode}` : "online"}</p>
                  </div>
                  <Video className="mr-3 h-5 w-5 text-[#53BDEB]" />
                  <Phone className="h-4 w-4 text-[#53BDEB]" />
                </div>
                <div
                  className="min-h-0 flex-1 overflow-y-auto px-3 py-3"
                  style={{
                    backgroundColor: "#0B141A",
                    backgroundImage: "radial-gradient(circle at 18px 18px, rgba(255,255,255,.035) 1px, transparent 1px)",
                    backgroundSize: "28px 28px",
                  }}
                >
                  <div className="mb-3 flex justify-center">
                    <span className="rounded-md bg-[#202C33] px-3 py-1 text-[10px] text-slate-300">Today</span>
                  </div>
                  {showHeaderImage && cardUrl && (
                    <img src={cardUrl} alt="WhatsApp template image" className="mb-2 max-h-36 w-full rounded-lg object-cover" />
                  )}
                  <div className="ml-auto max-w-[76%] rounded-[12px] rounded-br-[4px] bg-[#005C4B] px-3 py-2 text-[14.5px] leading-snug text-white shadow-sm">
                    <p className="whitespace-pre-wrap break-words">
                      {message.trim() ? templatePreview : "Your WhatsApp template preview appears here."}
                    </p>
                    <div className="mt-2 space-y-1.5">
                      {templateButtons.map((button) => (
                        <div key={button} className="rounded-md border-t border-white/10 py-1.5 text-center text-[12px] font-medium text-[#53BDEB]">{button}</div>
                      ))}
                    </div>
                    <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-slate-300">
                      <span>22:19</span>
                      <CheckCheck size={13} className="text-[#53BDEB]" />
                    </div>
                  </div>
                </div>
                <div className="flex h-[62px] shrink-0 items-center gap-2 bg-[#202C33] px-3 pb-2">
                  <Plus size={20} className="text-[#8696A0] shrink-0" />
                  <div className="h-9 min-w-0 flex-1 rounded-full bg-[#2A3942] px-3 py-2 text-[13px] text-slate-300">Message</div>
                  <Camera size={20} className="text-[#8696A0] shrink-0" />
                  <Mic size={19} className="text-[#8696A0] shrink-0" />
                </div>
              </div>
            )}
          </div>
        </div>
        <p className="py-2 text-center text-[10px] font-medium text-slate-500">iPhone 18 Pro Max · Live preview</p>
      </div>
    </aside>
  );
}
