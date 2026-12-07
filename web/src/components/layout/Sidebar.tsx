"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard, Calendar,
  Palette, UserCog, Settings, LogOut,
  MessageSquare, Sun, Moon, ScanLine, ReceiptText,
} from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import { cn } from "@/lib/utils";
import api from "@/lib/api";
import { useTheme } from "@/hooks/useTheme";

const navItems = [
  { href: "/dashboard",   label: "Dashboard",    icon: LayoutDashboard },
  { href: "/events",      label: "Events",        icon: Calendar, staff: true as const },
  { href: "/invitations", label: "Card Design",   icon: Palette, permission: "canDesignCards" as const },
  { href: "/invoices",    label: "Invoices",      icon: ReceiptText, adminOnly: true },
  { href: "/messages",    label: "Messages",       icon: MessageSquare, permission: "canSendMessages" as const },
  { href: "/staff",       label: "Staff",         icon: UserCog, adminOnly: true },
  { href: "/settings",    label: "Settings",      icon: Settings },
];

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, clear } = useAuthStore();
  const { isDark, toggle: toggleTheme } = useTheme();

  const handleLogout = async () => {
    try { await api.post("/auth/logout"); } catch {}
    clear();
    router.push("/login");
  };

  return (
    <div
      className="flex flex-col h-full"
      style={{
        backgroundColor: isDark ? "var(--surface)" : "#10233f",
        borderRight: isDark ? "1px solid var(--border)" : "1px solid rgba(255,255,255,0.06)",
      }}
    >
      {/* Logo */}
      <div className="p-5" style={{ borderBottom: "1px solid var(--border)" }}>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-entron-blue rounded-[14px] flex items-center justify-center shadow-lg shadow-blue-900/20">
            <span className="text-white font-bold text-lg leading-none">E</span>
          </div>
          <div>
            <p className="font-bold text-base" style={{ color: isDark ? "var(--text)" : "#ffffff" }}>Entron</p>
            <p className="text-xs" style={{ color: isDark ? "var(--text-muted)" : "rgba(255,255,255,0.58)" }}>
              {user?.role === "ADMIN" ? "Admin Panel" : "Staff Panel"}
            </p>
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {navItems
          .filter((item) => {
            if (item.adminOnly) return user?.role === "ADMIN";
            if ("permission" in item && item.permission) {
              if (user?.role === "ADMIN") return true;
              return Boolean(user?.[item.permission]);
            }
            return true;
          })
          .map(({ href, label, icon: Icon }) => {
            const active = pathname.startsWith(href);
            return (
              <Link key={href} href={href} className={cn("nav-item", active && "active")}>
                <Icon className="w-4 h-4 flex-shrink-0" />
                {label}
              </Link>
            );
          })}
      </nav>

      {/* Start Scanning CTA */}
      <div className="px-3 pb-3">
        <Link href="/scanner"
          className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl text-sm font-semibold text-white"
          style={{ background: "linear-gradient(135deg,#1e3a8a,#1e3a8a)", boxShadow: "0 2px 8px rgba(30,58,138,0.35)" }}>
          <ScanLine className="w-4 h-4" />
          Start Scanning
        </Link>
      </div>

      {/* Bottom controls */}
      <div className="p-3 space-y-1.5" style={{ borderTop: "1px solid var(--border)" }}>
        {/* Theme toggle */}
        <button onClick={toggleTheme}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium w-full transition-all"
          style={{ backgroundColor: "var(--surface-2)", color: "var(--text-muted)", border: "1px solid var(--border)" }}>
          {isDark ? <><Sun className="w-3.5 h-3.5 text-amber-400" /> Light Mode</> : <><Moon className="w-3.5 h-3.5" /> Dark Mode</>}
        </button>

        {/* User */}
        <div className="flex items-center gap-3 px-2 py-2 rounded-xl" style={{ backgroundColor: "var(--surface-2)" }}>
          <div className="w-8 h-8 bg-entron-blue/15 rounded-full flex items-center justify-center flex-shrink-0 ring-2 ring-entron-blue/20">
            <span className="text-entron-blue font-bold text-sm">{user?.name?.[0]?.toUpperCase()}</span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold truncate" style={{ color: "var(--text)" }}>{user?.name}</p>
            <p className="text-xs capitalize" style={{ color: "var(--text-muted)" }}>{(user?.role ?? "").toLowerCase()}</p>
          </div>
          <button onClick={handleLogout} className="p-1.5 rounded-lg hover:text-red-500 transition-colors" style={{ color: "var(--text-faint)" }}>
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
