import { create } from "zustand";

export interface ScanResult {
  status: "SUCCESS" | "ALREADY_SCANNED" | "INVALID_QR" | "WRONG_EVENT" | "LIMIT_REACHED" | "PENDING_ADMISSIONS";
  guest?: {
    id: string;
    firstName: string;
    lastName: string;
    guestType: string;
    maxAdmissions: number;
    admissionsUsed: number;
    tableNumber?: string | null;
  };
  admissionCount?: number;
  message: string;
  timestamp?: string;
  staffName?: string;
}

interface ScanState {
  lastResult: ScanResult | null;
  recentScans: ScanResult[];
  setResult: (result: ScanResult) => void;
  clearResult: () => void;
}

export const useScanStore = create<ScanState>((set) => ({
  lastResult: null,
  recentScans: [],
  setResult: (result) =>
    set((state) => ({
      lastResult: result,
      recentScans: [result, ...state.recentScans].slice(0, 50),
    })),
  clearResult: () => set({ lastResult: null }),
}));
