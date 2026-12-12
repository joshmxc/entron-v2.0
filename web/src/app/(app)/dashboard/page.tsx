"use client";

import useSWR from "swr";
import Link from "next/link";
import {
  Users,
  CheckCircle,
  QrCode,
  TrendingUp,
  AlertCircle,
  ScanLine,
  ArrowUpRight,
  Palette,
  ReceiptText,
  Mail,
  CalendarDays,
  ChevronRight,
} from "lucide-react";
import api from "@/lib/api";
import { useAuthStore } from "@/store/authStore";
import { useScanStore } from "@/store/scanStore";
import { formatDate } from "@/lib/utils";

const fetcher = (url: string) => api.get(url).then((response) => response.data);

function ScanTrendChart({
  labels,
  success,
  issues,
}: {
  labels: string[];
  success: number[];
  issues: number[];
}) {
  const width = 640;
  const height = 190;
  const padX = 18;
  const padY = 18;
  const max = Math.max(...success, ...issues, 1);
  const points = success.map((value, index) => {
    const x = padX + (index * (width - padX * 2)) / Math.max(success.length - 1, 1);
    const y = height - padY - (value / max) * (height - padY * 2);
    return `${x},${y}`;
  });
  const issuePoints = issues.map((value, index) => {
    const x = padX + (index * (width - padX * 2)) / Math.max(issues.length - 1, 1);
    const y = height - padY - (value / max) * (height - padY * 2);
    return `${x},${y}`;
  });

  return (
    <div className="w-full overflow-hidden">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-[190px] w-full" role="img" aria-label="Successful and issue scan trend">
        {[0, 1, 2, 3].map((line) => {
          const y = padY + line * ((height - padY * 2) / 3);
          return <line key={line} x1={padX} x2={width - padX} y1={y} y2={y} stroke="var(--border)" strokeWidth="1" />;
        })}
        {issuePoints.length > 0 && (
          <polyline points={issuePoints.join(" ")} fill="none" stroke="#ef4444" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        )}
        {points.length > 0 && (
          <polyline points={points.join(" ")} fill="none" stroke="#22c55e" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        )}
        {success.map((value, index) => {
          const x = padX + (index * (width - padX * 2)) / Math.max(success.length - 1, 1);
          const y = height - padY - (value / max) * (height - padY * 2);
          return <circle key={index} cx={x} cy={y} r="4" fill="#22c55e" stroke="var(--surface)" strokeWidth="2" />;
        })}
      </svg>
      {labels.length > 0 && (
        <div className="mt-1 grid" style={{ gridTemplateColumns: `repeat(${labels.length}, minmax(0, 1fr))` }}>
          {labels.map((label, index) => (
            <span key={`${label}-${index}`} className="text-center text-[9px]" style={{ color: "var(--text-faint)" }}>{label}</span>
          ))}
        </div>
      )}
    </div>
  );
}

function MiniBars({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(...values, 1);
  return (
    <div className="flex h-9 items-end gap-1">
      {values.map((value, index) => (
        <span
          key={index}
          className="w-1.5 rounded-full opacity-90"
          style={{ height: `${Math.max(18, (value / max) * 100)}%`, backgroundColor: color }}
        />
      ))}
    </div>
  );
}

function MetricCard({
  label,
  value,
  detail,
  icon: Icon,
  color,
  values,
}: {
  label: string;
  value: string;
  detail: string;
  icon: React.ElementType;
  color: string;
  values: number[];
}) {
  return (
    <div
      className="mobile-dashboard-card card-hover min-w-0 rounded-2xl border p-4"
      style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)", boxShadow: "var(--shadow)" }}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em]" style={{ color: "var(--text-muted)" }}>
            {label}
          </p>
          <p className="mt-2 text-2xl font-bold tracking-tight" style={{ color: "var(--text)" }}>{value}</p>
          <p className="mt-1 text-[11px]" style={{ color: "var(--text-muted)" }}>{detail}</p>
        </div>
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ backgroundColor: `${color}18`, color }}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <div className="mt-3 flex items-end justify-between">
        <span className="text-[11px] font-semibold" style={{ color }}>
          Live
        </span>
        <MiniBars values={values} color={color} />
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuthStore();
  const { recentScans } = useScanStore();
  const isAdmin = user?.role === "ADMIN";

  const { data: stats } = useSWR(
    `/dashboard/${isAdmin ? "admin" : "staff"}/summary`,
    fetcher,
    { refreshInterval: 15000, revalidateOnFocus: false }
  );

  const { data: scansResult } = useSWR(
    "/scans?pageSize=6",
    fetcher,
    { refreshInterval: 15000, revalidateOnFocus: false }
  );

  const dashboardScans = scansResult?.data ?? recentScans;
  const eventData = stats?.data?.event ?? stats?.data;
  const total = Number(eventData?.totalGuests ?? 0);
  const checkedIn = Number(eventData?.checkedIn ?? 0);
  const attendance = total > 0 ? Math.round((checkedIn / total) * 100) : 0;
  const rsvp = eventData?.rsvp ?? { pending: 0, attending: 0, declined: 0, attendees: 0 };
  const paymentAmount = Number(stats?.data?.payments?.amount ?? 0);
  const eventCount = Number(stats?.data?.eventCount ?? 0);
  const staff = Array.isArray(stats?.data?.staff)
    ? stats.data.staff
    : (Array.isArray(stats?.data?.staff?.list) ? stats.data.staff.list : []);
  const chart = stats?.data?.chart ?? { labels: [], success: [], issues: [] };
  const validToday = Number(stats?.data?.staff?.todayValid ?? 0);
  const invalidToday = Number(stats?.data?.staff?.todayInvalid ?? 0);

  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em]" style={{ color: "var(--text-muted)" }}>
            Entron workspace
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight" style={{ color: "var(--text)" }}>
            Dashboard
          </h1>
          <p className="mt-1 text-sm" style={{ color: "var(--text-muted)" }}>
            {`All events (${eventCount}) · Welcome back, ${user?.name ?? "Admin"}`}
          </p>
        </div>
        <Link
          href="/scanner"
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-white"
          style={{ backgroundColor: "#1e3a8a", boxShadow: "0 8px 20px rgba(30,58,138,0.18)" }}
        >
          <ScanLine className="h-4 w-4" />
          Start scanning
        </Link>
      </div>

      <div className="mobile-dashboard-grid grid grid-cols-2 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Total guests"
          value={total.toLocaleString()}
          detail={`${checkedIn.toLocaleString()} currently checked in`}
          icon={Users}
          color="#2563eb"
          values={[total, checkedIn, rsvp.attending, rsvp.attendees]}
        />
        <MetricCard
          label="Check-in level"
          value={`${attendance}%`}
          detail={`${validToday} valid scans today`}
          icon={CheckCircle}
          color="#22c55e"
          values={[validToday, checkedIn, attendance, total]}
        />
        <MetricCard
          label="RSVP confirmed"
          value={Number(rsvp.attendees ?? 0).toLocaleString()}
          detail={`${Number(rsvp.pending ?? 0)} pending · ${Number(rsvp.declined ?? 0)} declined`}
          icon={CalendarDays}
          color="#a855f7"
          values={[rsvp.pending, rsvp.attending, rsvp.declined, rsvp.attendees]}
        />
        <MetricCard
          label="Payment revenue"
          value={`TZS ${paymentAmount.toLocaleString()}`}
          detail="Completed event payments"
          icon={TrendingUp}
          color="#f97316"
          values={[paymentAmount, validToday, attendance, checkedIn]}
        />
      </div>

      <div
        className="card-hover rounded-2xl border p-4 sm:p-5"
        style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)", boxShadow: "var(--shadow)" }}
      >
        <div className="mb-2 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold" style={{ color: "var(--text)" }}>Scan activity</p>
            <p className="mt-1 text-xs" style={{ color: "var(--text-muted)" }}>Successful entries and issues over 12 hours</p>
          </div>
          <div className="flex items-center gap-3 text-[10px] font-semibold">
            <span className="flex items-center gap-1.5 text-green-500"><span className="h-2 w-2 rounded-full bg-green-500" />Success</span>
            <span className="flex items-center gap-1.5 text-red-500"><span className="h-2 w-2 rounded-full bg-red-500" />Issues</span>
          </div>
        </div>
        <ScanTrendChart labels={chart.labels} success={chart.success} issues={chart.issues} />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.45fr)_minmax(300px,0.55fr)]">
        <div
          className="rounded-2xl border p-5"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)", boxShadow: "var(--shadow)" }}
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-bold" style={{ color: "var(--text)" }}>Guest attendance</p>
              <p className="mt-1 text-xs" style={{ color: "var(--text-muted)" }}>Entry progress for this event</p>
            </div>
            <span className="rounded-full px-2.5 py-1 text-xs font-bold text-white" style={{ backgroundColor: "#22c55e" }}>
              {attendance}%
            </span>
          </div>

          <div className="mt-5 grid items-center gap-5 sm:grid-cols-[190px_minmax(0,1fr)]">
            <div
              className="mx-auto flex h-44 w-44 items-center justify-center rounded-full"
              style={{
                background: `conic-gradient(#22c55e ${attendance}%, #e7edf5 ${attendance}% 100%)`,
              }}
            >
              <div
                className="flex h-[118px] w-[118px] flex-col items-center justify-center rounded-full"
                style={{ backgroundColor: "var(--surface)" }}
              >
                <span className="text-3xl font-bold" style={{ color: "var(--text)" }}>{attendance}%</span>
                <span className="mt-1 text-xs" style={{ color: "var(--text-muted)" }}>checked in</span>
              </div>
            </div>

            <div className="space-y-4">
              {[
                { label: "Checked in", value: checkedIn, color: "#22c55e" },
                { label: "Pending arrival", value: Math.max(total - checkedIn, 0), color: "#94a3b8" },
                { label: "RSVP attending", value: Number(rsvp.attending ?? 0), color: "#a855f7" },
              ].map((row) => (
                <div key={row.label}>
                  <div className="mb-1.5 flex justify-between text-xs">
                    <span style={{ color: "var(--text-muted)" }}>{row.label}</span>
                    <strong style={{ color: "var(--text)" }}>{row.value.toLocaleString()}</strong>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full" style={{ backgroundColor: "var(--surface-2)" }}>
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${total > 0 ? Math.min((row.value / total) * 100, 100) : 0}%`,
                        backgroundColor: row.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div
          className="relative overflow-hidden rounded-2xl p-5 text-white"
          style={{ background: "linear-gradient(135deg,#10233f 0%,#164e63 58%,#22c55e 145%)", minHeight: 250 }}
        >
          <div className="absolute -right-12 -top-16 h-44 w-44 rounded-full border border-white/10" />
          <div className="absolute -bottom-20 -right-6 h-52 w-52 rounded-full bg-white/5" />
          <div className="relative">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15">
              <QrCode className="h-5 w-5" />
            </div>
            <p className="mt-5 text-xs font-semibold uppercase tracking-[0.14em] text-white/70">Live entry</p>
            <h2 className="mt-2 max-w-xs text-2xl font-bold leading-tight">Ready for the next guest</h2>
            <p className="mt-2 max-w-xs text-xs leading-5 text-white/70">
              Open the scanner and keep the guest entry flow moving.
            </p>
            <Link
              href="/scanner"
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-slate-900"
            >
              Open scanner
              <ChevronRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(300px,0.45fr)]">
        <div
          className="min-w-0 rounded-2xl border p-5"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)", boxShadow: "var(--shadow)" }}
        >
          <div className="mb-4 flex items-center justify-between">
            <div>
              <p className="text-sm font-bold" style={{ color: "var(--text)" }}>Recent check-ins</p>
              <p className="mt-1 text-xs" style={{ color: "var(--text-muted)" }}>Latest scanned guests</p>
            </div>
            <Link href="/guests" className="flex items-center gap-1 text-xs font-bold text-entron-blue">
              View all <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {dashboardScans.length === 0 ? (
            <div className="py-12 text-center">
              <QrCode className="mx-auto h-9 w-9" style={{ color: "var(--text-faint)" }} />
              <p className="mt-3 text-sm" style={{ color: "var(--text-muted)" }}>No recent scans</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr style={{ color: "var(--text-muted)" }}>
                    {["Guest", "Type", "Time", "Status"].map((heading) => (
                      <th key={heading} className="pb-3 text-left text-[11px] font-semibold uppercase tracking-wide">
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {dashboardScans.slice(0, 6).map((scan: Record<string, unknown>, index: number) => {
                    const guest = scan.guest as Record<string, unknown> | undefined;
                    return (
                      <tr key={index} style={{ borderTop: "1px solid var(--border)" }}>
                        <td className="py-3 font-semibold" style={{ color: "var(--text)" }}>
                          {guest ? `${guest.firstName ?? ""} ${guest.lastName ?? ""}`.trim() : "Unknown guest"}
                        </td>
                        <td className="py-3 text-xs" style={{ color: "var(--text-muted)" }}>{String(guest?.guestType ?? "Guest")}</td>
                        <td className="py-3 text-xs" style={{ color: "var(--text-muted)" }}>
                          {(scan.createdAt ?? scan.timestamp)
                            ? formatDate(String(scan.createdAt ?? scan.timestamp), "HH:mm")
                            : "—"}
                        </td>
                        <td className="py-3">
                          <span className={`badge ${scan.status === "SUCCESS" ? "badge-green" : "badge-red"}`}>
                            {scan.status === "SUCCESS" ? "Entered" : "Invalid"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="space-y-4">
          {isAdmin && staff.length > 0 ? (
            <div
              className="rounded-2xl border p-5"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)", boxShadow: "var(--shadow)" }}
            >
              <p className="text-sm font-bold" style={{ color: "var(--text)" }}>Top staff</p>
              <div className="mt-3 space-y-2">
                {[...staff]
                  .sort((a: Record<string, number>, b: Record<string, number>) => (b.total ?? 0) - (a.total ?? 0))
                  .slice(0, 4)
                  .map((member: Record<string, unknown>, index: number) => (
                    <div
                      key={String(member.id)}
                      className="flex items-center gap-3 rounded-xl px-3 py-2"
                      style={{ backgroundColor: "var(--surface-2)" }}
                    >
                      <span className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-white" style={{ backgroundColor: index === 0 ? "#f59e0b" : "#94a3b8" }}>
                        {index + 1}
                      </span>
                      <p className="min-w-0 flex-1 truncate text-sm font-semibold" style={{ color: "var(--text)" }}>{String(member.name)}</p>
                      <span className="text-sm font-bold text-entron-blue">{String(member.total ?? 0)}</span>
                    </div>
                  ))}
              </div>
            </div>
          ) : (
            <div
              className="rounded-2xl border p-5"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)", boxShadow: "var(--shadow)" }}
            >
              <p className="text-sm font-bold" style={{ color: "var(--text)" }}>My scans today</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <div className="rounded-xl p-3 text-center" style={{ backgroundColor: "rgba(34,197,94,0.09)" }}>
                  <p className="text-2xl font-bold text-green-600">{validToday}</p>
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>Valid</p>
                </div>
                <div className="rounded-xl p-3 text-center" style={{ backgroundColor: "rgba(239,68,68,0.09)" }}>
                  <p className="text-2xl font-bold text-red-500">{invalidToday}</p>
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>Invalid</p>
                </div>
              </div>
            </div>
          )}

          <div
            className="rounded-2xl border p-4"
            style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)", boxShadow: "var(--shadow)" }}
          >
            <p className="mb-3 text-sm font-bold" style={{ color: "var(--text)" }}>Quick actions</p>
            {[
              { href: "/guests", icon: Users, label: "Manage guests" },
              { href: "/invitations", icon: Palette, label: "Design cards" },
              { href: "/messages", icon: Mail, label: "Send messages" },
              { href: "/invoices", icon: ReceiptText, label: "Create invoice", adminOnly: true },
            ].filter((action) => !action.adminOnly || isAdmin).map(({ href, icon: Icon, label }) => (
              <Link
                key={href}
                href={href}
                className="group flex items-center gap-3 rounded-xl px-3 py-2.5 transition-all hover:-translate-y-px hover:bg-[var(--surface-2)]"
                style={{ color: "var(--text)" }}
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ backgroundColor: "var(--surface-2)" }}>
                  <Icon className="h-4 w-4 text-entron-blue" />
                </span>
                <span className="flex-1 text-sm font-medium">{label}</span>
                <ChevronRight className="h-4 w-4" style={{ color: "var(--text-faint)" }} />
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
