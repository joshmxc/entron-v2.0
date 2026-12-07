"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/authStore";
import Sidebar from "@/components/layout/Sidebar";
import BottomNav from "@/components/layout/BottomNav";
import Header from "@/components/layout/Header";
import { useOfflineQueue } from "@/hooks/useOfflineQueue";
import ThemeProvider from "@/components/ThemeProvider";
import api from "@/lib/api";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, accessToken } = useAuthStore();
  const router = useRouter();
  const [ready, setReady] = useState(false);
  useOfflineQueue();

  useEffect(() => {
    let cancelled = false;
    const restoreSession = async () => {
      await useAuthStore.persist?.rehydrate?.();
      if (cancelled) return;
      const current = useAuthStore.getState();
      if (current.accessToken) {
        if (!cancelled) setReady(true);
        return;
      }
      try {
        const response = await api.post("/auth/refresh");
        if (cancelled) return;
        useAuthStore.getState().setAccessToken(response.data.data.accessToken);
        setReady(true);
      } catch {
        if (!cancelled) {
          useAuthStore.getState().clear();
          setReady(true);
        }
      }
    };
    void restoreSession();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (ready && (!user || !accessToken)) router.push("/login");
  }, [ready, user, accessToken, router]);

  if (!ready || !user) return null;

  return (
    <ThemeProvider>
    <div className="flex min-h-screen w-full max-w-[100vw] overflow-x-hidden">
      {/* Sidebar — desktop only */}
      <aside className="hidden md:flex w-64 flex-col fixed inset-y-0 left-0 z-20">
        <Sidebar />
      </aside>

      {/* Main content */}
      <div className="min-w-0 w-full flex-1 md:ml-64 flex flex-col min-h-screen">
        <Header />
        <main className="flex-1 min-w-0 w-full max-w-[100vw] px-3 py-4 sm:px-5 md:px-7 md:py-6 pb-24 md:pb-8 overflow-x-hidden">
          {children}
        </main>
      </div>

      {/* Bottom nav — mobile only */}
      <BottomNav />
    </div>
    </ThemeProvider>
  );
}
