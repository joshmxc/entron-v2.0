"use client";
import { useEffect, useState } from "react";
import { useAuthStore } from "@/store/authStore";
import { BrandMark } from "@/components/BrandLogo";

export default function StoreProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    useAuthStore.persist.rehydrate();
    // Give rehydration one tick to complete
    setHydrated(true);
  }, []);

  if (!hydrated) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: "var(--bg)" }}>
        <BrandMark size={64} className="rounded-2xl shadow-lg" />
      </div>
    );
  }

  return <>{children}</>;
}
