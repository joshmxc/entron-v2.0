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
      className="md:hidden fixed bottom-0 left-0 right-0 z-30 backdrop-blur-xl"
      style={{ backgroundColor: "var(--header)", borderTop: "1px solid var(--border)" }}
    >
      <div
        className="grid h-[68px] w-full items-center justify-items-center px-1"
        style={{ gridTemplateColumns: `repeat(${visibleItems.length}, minmax(0, 1fr))`, paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        {visibleItems.map(({ href, label, icon: Icon, highlight }) => {
          const active = pathname.startsWith(href);

          // Icon container background
          const containerCls = cn(
            "w-10 h-10 flex items-center justify-center rounded-xl transition-all",
            highlight && active  ? "bg-entron-blue shadow-lg" :
            highlight && !active ? "bg-entron-blue/10"        :
            active               ? "bg-entron-blue/10"        : ""
          );

          // Icon colour — white only when it's the highlighted Scan button AND active
          const iconCls = cn(
            "w-5 h-5 transition-colors",
            highlight && active ? "text-white" :
            active || highlight ? "text-entron-blue" : ""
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
              {highlight && (
                <span
                  className="absolute -top-4 flex h-12 w-12 items-center justify-center rounded-full border-[5px]"
                  style={{ borderColor: "var(--header)", backgroundColor: active ? "var(--accent)" : "var(--surface)", boxShadow: "0 8px 20px rgba(37,99,235,.28)" }}
                >
                  <Icon className={cn("h-5 w-5", active ? "text-white" : "text-entron-blue")} />
                </span>
              )}
              <div className={highlight ? "h-7 w-10" : cn(containerCls, "h-9 w-9")}>
                {!highlight && (
                <Icon className={iconCls} style={iconStyle} />
                )}
              </div>
              <span
                className={cn("mt-auto pb-1.5 text-[10px] font-medium truncate", highlight ? "pt-5" : "", active ? "text-entron-blue" : "")}
                style={!active ? { color: "var(--text-faint)" } : {}}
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
