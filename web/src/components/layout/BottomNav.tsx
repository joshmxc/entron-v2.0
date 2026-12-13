"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Calendar, QrCode, Palette, MessageSquare } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/authStore";
import { useTheme } from "@/hooks/useTheme";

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
  const { isDark } = useTheme();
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
      className="md:hidden fixed bottom-0 left-0 right-0 z-30 px-3 pb-[calc(12px+env(safe-area-inset-bottom))] pt-2"
      style={{ background: "linear-gradient(to top, rgba(8,18,38,0.24), transparent)" }}
    >
      <div
        className="mx-auto grid h-[68px] max-w-[430px] items-center justify-items-center rounded-[34px] border border-white/10 px-2 shadow-[0_18px_45px_rgba(8,18,38,0.38)]"
        style={{
          gridTemplateColumns: `repeat(${visibleItems.length}, minmax(0, 1fr))`,
          border: isDark ? "1px solid rgba(255,255,255,0.10)" : "1px solid rgba(30,58,138,0.10)",
          background: isDark
            ? "linear-gradient(145deg, #111b2e 0%, #090f1d 72%)"
            : "linear-gradient(145deg, rgba(255,255,255,0.98) 0%, rgba(246,248,252,0.98) 72%)",
          boxShadow: isDark
            ? "0 18px 45px rgba(8,18,38,0.38)"
            : "0 18px 45px rgba(30,58,138,0.16)",
        }}
      >
        {visibleItems.map(({ href, label, icon: Icon, highlight }) => {
          const active = pathname.startsWith(href);

          // Icon container background
          const containerCls = active
            ? "absolute left-1/2 top-1/2 h-[56px] w-[56px] -translate-x-1/2 -translate-y-[58%]"
            : "h-10 w-10";

          const iconCls = "w-5 h-5";

          const iconStyle = !active && !highlight
            ? { color: isDark ? "rgba(203,213,225,0.72)" : "#64748b" }
            : {};

          return (
            <Link
              key={href}
              href={href}
              aria-label={label}
              aria-current={active ? "page" : undefined}
              className="relative flex h-full w-full min-w-0 flex-col items-center justify-center px-1"
            >
              <div
                className={containerCls + " flex items-center justify-center"}
                style={active ? {
                  borderRadius: "28px",
                  border: isDark ? "1px solid rgba(255,255,255,0.38)" : "1px solid rgba(23,70,209,0.16)",
                  background: isDark
                    ? "linear-gradient(145deg, rgba(255,255,255,0.26), rgba(255,255,255,0.08))"
                    : "linear-gradient(145deg, #1746d1 0%, #12347a 100%)",
                  boxShadow: isDark
                    ? "inset 0 1px 0 rgba(255,255,255,0.34), 0 10px 24px rgba(0,0,0,0.32)"
                    : "inset 0 1px 0 rgba(255,255,255,0.28), 0 10px 24px rgba(23,70,209,0.28)",
                  backdropFilter: "blur(14px)",
                } : undefined}
              >
                <Icon
                  className={iconCls}
                  style={active ? { color: "#ffffff" } : iconStyle}
                />
              </div>
              <span
                className={cn("absolute bottom-2.5 text-[10px] font-medium truncate", active ? "text-white" : "")}
                style={!active
                  ? { color: isDark ? "rgba(203,213,225,0.72)" : "#64748b" }
                  : { color: isDark ? "#ffffff" : "#1746d1" }}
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
