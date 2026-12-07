"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Calendar, QrCode, Palette, MessageSquare } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/authStore";

const items = [
  { href: "/dashboard",   label: "Home",     icon: LayoutDashboard },
  { href: "/events",      label: "Events",   icon: Calendar },
  { href: "/scanner",     label: "Scan",     icon: QrCode, highlight: true },
  { href: "/invitations", label: "Cards",    icon: Palette },
  { href: "/messages",    label: "Messages", icon: MessageSquare },
];

export default function BottomNav() {
  const pathname = usePathname();
  const { user } = useAuthStore();
  const visibleItems = items.filter((item) => {
    if (user?.role === "ADMIN") return true;
    if (item.href === "/invitations") return Boolean(user?.canDesignCards);
    if (item.href === "/messages") return Boolean(user?.canSendMessages);
    if (item.href === "/scanner") return Boolean(user?.canScan);
    return true;
  });

  return (
    <nav
      aria-label="Mobile navigation"
      className="entron-liquid-nav md:hidden fixed z-30"
      style={{
        left: 10,
        right: 10,
        bottom: "calc(10px + env(safe-area-inset-bottom))",
      }}
    >
      <span
        className="liquid-nav-active"
        style={{
          width: 76,
          left: `calc(${(100 / visibleItems.length) * Math.max(0, visibleItems.findIndex((item) => pathname.startsWith(item.href)))}% + ${100 / visibleItems.length / 2}% - 38px)`,
        }}
      />
      <div
        className="relative z-10 grid h-[64px] w-full items-center justify-items-center"
        style={{ gridTemplateColumns: `repeat(${visibleItems.length}, minmax(0, 1fr))`, paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        {visibleItems.map(({ href, label, icon: Icon, highlight }) => {
          const active = pathname.startsWith(href);

          // Icon container background
          const containerCls = cn(
            "flex h-6 w-9 items-center justify-center rounded-lg transition-all",
            active ? "text-white" : ""
          );

          const iconCls = cn(
            "w-[19px] h-[19px] transition-colors",
            active ? "text-white" : ""
          );

          const iconStyle = !active && !highlight ? { color: "var(--text-faint)" } : {};

          return (
            <Link
              key={href}
              href={href}
              aria-label={label}
              aria-current={active ? "page" : undefined}
              className="relative flex h-full w-full min-w-0 flex-col items-center justify-center gap-1 px-1"
            >
              <div className={containerCls}>
                <Icon className={iconCls} style={iconStyle} />
              </div>
              <span
                className={cn("mt-0.5 truncate text-[9px] font-semibold", active ? "text-white" : "")}
                style={!active ? { color: "rgba(235,235,245,.68)" } : {}}
              >
                {label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
