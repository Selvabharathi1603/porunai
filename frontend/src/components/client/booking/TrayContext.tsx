"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";
import { useToast } from "@/components/shared/ToastContext";

export interface TrayItem {
  id: string;
  facility: "Co-Work" | "Saltwater Pool" | "Grand Banquet" | "Club Cafe" | "Club Pass";
  title: string;
  subtitle: string;
  dateLabel: string;
  slotLabel?: string;
  quantityLabel?: string;
  amount: number;
  isEstimate?: boolean;
}

interface TrayContextValue {
  items: TrayItem[];
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  addItem: (item: Omit<TrayItem, "id">) => void;
  removeItem: (id: string) => void;
  clearTray: () => void;
  totalAmount: number;
}

const TrayContext = createContext<TrayContextValue | null>(null);

const STORAGE_KEY = "porunai_multi_booking_tray_v1";

export function TrayProvider({ children }: { children: React.ReactNode }) {
  const { showToast } = useToast();
  const [items, setItems] = useState<TrayItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setItems(parsed);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // ignore storage errors
    }
  }, [items]);

  const addItem = useCallback(
    (item: Omit<TrayItem, "id">) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setItems((prev) => [...prev, { ...item, id }]);
      setIsOpen(true);
      showToast(`Added "${item.title}" to booking tray.`, "success");
    },
    [showToast]
  );

  const removeItem = useCallback(
    (id: string) => {
      setItems((prev) => prev.filter((i) => i.id !== id));
      showToast("Removed item from tray.", "info");
    },
    [showToast]
  );

  const clearTray = useCallback(() => {
    setItems([]);
  }, []);

  const totalAmount = items.reduce((sum, i) => sum + (i.amount || 0), 0);

  return (
    <TrayContext.Provider
      value={{
        items,
        isOpen,
        setIsOpen,
        addItem,
        removeItem,
        clearTray,
        totalAmount,
      }}
    >
      {children}
    </TrayContext.Provider>
  );
}

export function useTray() {
  const ctx = useContext(TrayContext);
  if (!ctx) {
    return {
      items: [] as TrayItem[],
      isOpen: false,
      setIsOpen: () => {},
      addItem: () => {},
      removeItem: () => {},
      clearTray: () => {},
      totalAmount: 0,
    };
  }
  return ctx;
}
