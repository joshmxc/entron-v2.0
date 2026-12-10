"use client";
import { usePathname, useRouter } from "next/navigation";
import { Bell, Sun, Moon, LogOut, WifiOff, ChevronDown, CheckCircle, XCircle, ScanLine, Search, LayoutDashboard, Calendar, Palette, ReceiptText, MessageSquare, UserCog } from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { useAuthStore } from "@/store/authStore";
import { useTheme } from "@/hooks/useTheme";
import { useScanStore } from "@/store/scanStore";
import api from "@/lib/api";
import { formatDate } from "@/lib/utils";
import useSWR from "swr";

const searchFetcher = (url: string) => api.get(url).then((response) => response.data);

const pageTitles: Record<string, string> = {
  "/dashboard":   "Dashboard",
  "/events":      "Events",
  "/guests":      "Guests",
  "/invitations": "Card Design",
  "/messages":    "Messages",
  "/staff":       "Staff",
  "/invoices":    "Invoices",
  "/settings":    "Settings",
  "/scanner":     "Scanner",
};

export default function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, clear } = useAuthStore();
  const { isDark, toggle: toggleTheme } = useTheme();
  const { recentScans } = useScanStore();
  const [online, setOnline] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [notificationCategory, setNotificationCategory] = useState<"ALL" | "SUCCESS" | "ISSUES">("ALL");
  const [lastSeenCount, setLastSeenCount] = useState(0);
  const menuRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const { data: eventsResult } = useSWR("/events", searchFetcher);
  const { data: usersResult } = useSWR(user?.role === "ADMIN" ? "/users" : null, searchFetcher);

  useEffect(() => {
    setOnline(navigator.onLine);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const isEventCardDesign = /^\/events\/[^/]+\/invitations(?:\/|$)/.test(pathname);
  const title = isEventCardDesign
    ? "Card Design"
    : Object.entries(pageTitles).find(([k]) => pathname.startsWith(k))?.[1] ?? "Entron";
  const unreadCount = recentScans.length - lastSeenCount;
  const filteredRecentScans = recentScans.filter((scan) =>
    notificationCategory === "ALL"
      ? true
      : notificationCategory === "SUCCESS"
        ? scan.status === "SUCCESS"
        : scan.status !== "SUCCESS"
  );

  const handleLogout = async () => {
    try { await api.post("/auth/logout"); } catch {}
    clear();
    router.push("/login");
  };

  const openNotifications = () => {
    setNotifOpen(!notifOpen);
    setLastSeenCount(recentScans.length);
  };

  const quickLinks = [
    { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
    { label: "Events", href: "/events", icon: Calendar },
    { label: "Card Design", href: "/invitations", icon: Palette, show: user?.role === "ADMIN" || Boolean(user?.canDesignCards) },
    { label: "Invoices", href: "/invoices", icon: ReceiptText, show: user?.role === "ADMIN" },
    { label: "Messages", href: "/messages", icon: MessageSquare, show: user?.role === "ADMIN" || Boolean(user?.canSendMessages) },
    { label: "Staff", href: "/staff", icon: UserCog, show: user?.role === "ADMIN" },
  ].filter((item) => item.show !== false);
  const query = search.trim().toLowerCase();
  const eventResults = (eventsResult?.data ?? [])
    .filter((event: { name?: string }) => !query || event.name?.toLowerCase().includes(query))
    .slice(0, 5)
    .map((event: { id: string; name: string }) => ({
      label: event.name,
      href: `/events/${event.id}`,
      icon: Calendar,
      category: "Event",
    }));
  const staffResults = (usersResult?.data ?? [])
    .filter((staff: { name?: string; role?: string }) => staff.role === "STAFF" && (!query || staff.name?.toLowerCase().includes(query)))
    .slice(0, 4)
    .map((staff: { id: string; name: string }) => ({
      label: staff.name,
      href: "/staff",
      icon: UserCog,
      category: "Staff",
    }));
  const filteredLinks = [
    ...quickLinks
      .filter((item) => !query || item.label.toLowerCase().includes(query))
      .map((item) => ({ ...item, category: "Section" })),
    ...eventResults,
    ...staffResults,
  ].slice(0, 12);

  return (
    <header className="entron-mobile-header h-16 flex items-center px-4 md:px-7 justify-between sticky top-0 z-10 backdrop-blur-xl"
      style={{ backgroundColor: "var(--header)", borderBottom: "1px solid var(--border)" }}>

      <h1 className="font-semibold text-base" style={{ color: "var(--text)" }}>{title}</h1>

      <div className="flex items-center gap-2">
        {/* Offline badge */}
        {!online && (
          <div className="hidden sm:flex items-center gap-1 text-xs px-2 py-1 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
            <WifiOff className="w-3 h-3" /> Offline
          </div>
        )}

        <button
          type="button"
          aria-label="Search Entron"
          onClick={() => setSearchOpen(true)}
          className="flex h-9 w-9 items-center justify-center rounded-xl transition-colors"
          style={{ backgroundColor: "var(--surface-2)", border: "1px solid var(--border)" }}
        >
          <Search className="h-4 w-4" style={{ color: "var(--text-muted)" }} />
        </button>

        {/* Theme toggle — mobile */}
        <button onClick={toggleTheme}
          className="md:hidden w-8 h-8 rounded-lg flex items-center justify-center transition-colors"
          style={{ backgroundColor: "var(--surface-2)", border: "1px solid var(--border)" }}>
          {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" style={{ color: "var(--text-muted)" }} />}
        </button>

        {/* Notifications */}
        <div className="relative" ref={notifRef}>
          <button onClick={openNotifications}
            className="relative w-8 h-8 rounded-lg flex items-center justify-center transition-colors"
            style={{ backgroundColor: "var(--surface-2)", border: "1px solid var(--border)" }}>
            <Bell className="w-4 h-4" style={{ color: "var(--text-muted)" }} />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 rounded-full flex items-center justify-center text-white text-[10px] font-bold">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 top-full mt-2 w-[calc(100vw-2rem)] max-w-80 rounded-xl z-50 overflow-hidden"
              style={{ backgroundColor: "var(--surface)", border: "1px solid var(--border)", boxShadow: "var(--shadow-md)" }}>
              <div className="px-4 py-3 flex items-center justify-between" style={{ borderBottom: "1px solid var(--border)" }}>
                <p className="font-semibold text-sm" style={{ color: "var(--text)" }}>Recent Scans</p>
                <span className="text-xs px-2 py-0.5 rounded-full bg-entron-blue/10 text-entron-blue font-medium">
                  {recentScans.length} total
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1 p-2" style={{ borderBottom: "1px solid var(--border)" }}>
                {(["ALL", "SUCCESS", "ISSUES"] as const).map((category) => (
                  <button
                    key={category}
                    type="button"
                    onClick={() => setNotificationCategory(category)}
                    className="rounded-lg px-2 py-1.5 text-[10px] font-bold transition-colors"
                    style={{
                      backgroundColor: notificationCategory === category ? "var(--surface-2)" : "transparent",
                      color: notificationCategory === category ? "var(--text)" : "var(--text-muted)",
                      border: "1px solid var(--border)",
                    }}
                  >
                    {category === "ALL" ? "All" : category === "SUCCESS" ? "Success" : "Issues"}
                  </button>
                ))}
              </div>

              <div className="max-h-72 overflow-y-auto">
                {filteredRecentScans.length === 0 ? (
                  <div className="py-8 text-center">
                    <ScanLine className="w-8 h-8 mx-auto mb-2" style={{ color: "var(--text-faint)" }} />
                    <p className="text-sm" style={{ color: "var(--text-muted)" }}>No matching notifications</p>
                  </div>
                ) : (
                  filteredRecentScans.slice(0, 10).map((scan, i) => (
                    <div key={i} className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-[var(--surface-2)]"
                      style={{ borderBottom: "1px solid var(--border)" }}>
                      <div className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 ${
                        scan.status === "SUCCESS" ? "bg-green-500/15" : "bg-red-500/15"
                      }`}>
                        {scan.status === "SUCCESS"
                          ? <CheckCircle className="w-4 h-4 text-green-500" />
                          : <XCircle className="w-4 h-4 text-red-500" />
                        }
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate" style={{ color: "var(--text)" }}>
                          {scan.guest ? `${scan.guest.firstName} ${scan.guest.lastName}` : "Unknown Guest"}
                        </p>
                        <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                          {scan.status === "SUCCESS" ? "Checked in" :
                           scan.status === "ALREADY_SCANNED" ? "Already scanned" :
                           scan.status === "LIMIT_REACHED" ? "Limit reached" :
                           scan.status === "WRONG_EVENT" ? "Wrong event" : "Invalid QR"}
                          {scan.staffName ? ` · ${scan.staffName}` : ""}
                        </p>
                      </div>
                      <span className="text-xs flex-shrink-0 mt-0.5" style={{ color: "var(--text-faint)" }}>
                        {scan.timestamp ? formatDate(scan.timestamp, "HH:mm") : ""}
                      </span>
                    </div>
                  ))
                )}
              </div>

              {filteredRecentScans.length > 0 && (
                <div className="px-4 py-2.5" style={{ borderTop: "1px solid var(--border)" }}>
                  <p className="text-xs text-center" style={{ color: "var(--text-muted)" }}>
                    Showing last {Math.min(filteredRecentScans.length, 10)} {notificationCategory === "ALL" ? "notifications" : "notifications"}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Avatar dropdown */}
        <div className="relative" ref={menuRef}>
          <button onClick={() => setMenuOpen(!menuOpen)}
            className="flex items-center gap-2 px-2 py-1 rounded-xl transition-colors"
            style={{ backgroundColor: menuOpen ? "var(--surface-2)" : "transparent" }}>
            <div className="w-7 h-7 bg-entron-blue/15 rounded-full flex items-center justify-center ring-2 ring-entron-blue/25">
              <span className="text-entron-blue font-bold text-xs">{user?.name?.[0]?.toUpperCase()}</span>
            </div>
            <span className="hidden sm:block text-sm font-medium" style={{ color: "var(--text)" }}>{user?.name}</span>
            <ChevronDown className="w-3.5 h-3.5 hidden sm:block" style={{ color: "var(--text-muted)" }} />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-full mt-2 w-44 max-w-[calc(100vw-2rem)] rounded-xl py-1 z-50"
              style={{ backgroundColor: "var(--surface)", border: "1px solid var(--border)", boxShadow: "var(--shadow-md)" }}>
              <div className="px-3 py-2 border-b" style={{ borderColor: "var(--border)" }}>
                <p className="text-sm font-semibold" style={{ color: "var(--text)" }}>{user?.name}</p>
                <p className="text-xs capitalize" style={{ color: "var(--text-muted)" }}>{(user?.role ?? "").toLowerCase()}</p>
              </div>
              <button onClick={handleLogout}
                className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors">
                <LogOut className="w-4 h-4" />
                Logout
              </button>
            </div>
          )}
        </div>
      </div>
      {searchOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-start justify-center px-3 pt-20 md:pt-24"
          style={{ backgroundColor: "rgba(2,6,23,.48)", backdropFilter: "blur(8px)" }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSearchOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Quick navigation"
            className="w-full max-w-lg overflow-hidden rounded-2xl"
            style={{ backgroundColor: "var(--surface)", border: "1px solid var(--border)", boxShadow: "var(--shadow-md)" }}
          >
            <div className="flex items-center gap-2 border-b px-3 py-3" style={{ borderColor: "var(--border)" }}>
              <Search className="h-4 w-4 shrink-0" style={{ color: "var(--text-muted)" }} />
              <input
                autoFocus
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setSearchOpen(false);
                }}
                placeholder="Search Entron..."
                className="border-0 bg-transparent p-0 text-sm focus:shadow-none"
              />
            </div>
            <div className="max-h-[360px] overflow-y-auto p-2">
              {filteredLinks.length === 0 ? (
                <p className="py-8 text-center text-sm" style={{ color: "var(--text-muted)" }}>No matching sections</p>
              ) : filteredLinks.map(({ label, href, icon: Icon, category }) => (
                <button
                  key={href}
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    setSearch("");
                    router.push(href);
                  }}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium transition-colors"
                  style={{ color: "var(--text)" }}
                  onMouseEnter={(event) => { event.currentTarget.style.backgroundColor = "var(--surface-2)"; }}
                  onMouseLeave={(event) => { event.currentTarget.style.backgroundColor = "transparent"; }}
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg" style={{ backgroundColor: "var(--surface-2)" }}>
                    <Icon className="h-4 w-4 text-entron-blue" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{label}</span>
                    <span className="block text-[10px] font-medium" style={{ color: "var(--text-faint)" }}>{category}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
