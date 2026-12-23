"use client";

import React, { useState } from "react";
import { CheckCircle2, Layers, Trash2, X } from "lucide-react";
import { useTray } from "./TrayContext";

export default function TrayDrawer() {
  const { items, isOpen, setIsOpen, removeItem, clearTray, totalAmount } =
    useTray();
  const [confirmedRef, setConfirmedRef] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleCheckout = () => {
    const code = `POR-TRAY-${Math.floor(100000 + Math.random() * 900000)}`;
    setConfirmedRef(code);
    clearTray();
  };

  return (
    <div className="fixed inset-0 z-[70] flex justify-end bg-black/65 backdrop-blur-sm">
      <div className="relative flex h-full w-full max-w-md flex-col border-l border-[#F5C724]/30 bg-[#081116] text-[#F4F6F5] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-5">
          <div className="flex items-center gap-2.5">
            <Layers className="h-5 w-5 text-[#F5C724]" />
            <div>
              <h2 className="text-base font-bold">Multi-Booking Tray</h2>
              <p className="text-xs text-[#B5C7BF]">
                {items.length} {items.length === 1 ? "item" : "items"} selected
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setConfirmedRef(null);
              setIsOpen(false);
            }}
            className="rounded-full p-2 text-[#B5C7BF] hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {confirmedRef && (
            <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/10 p-4 text-xs text-emerald-200 space-y-1">
              <div className="flex items-center gap-2 font-bold text-emerald-300 text-sm">
                <CheckCircle2 className="h-4 w-4" />
                <span>Combined Tray Confirmed!</span>
              </div>
              <p>
                Reference Code:{" "}
                <strong className="text-white">{confirmedRef}</strong>
              </p>
              <p className="text-emerald-200/80">
                ₹0.00 direct booking fee applied.
              </p>
            </div>
          )}

          {items.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#0f1e26]/60 p-8 text-center">
              <p className="text-sm font-medium text-[#F4F6F5]">
                Your Multi-Booking Tray is empty
              </p>
              <p className="mt-1 text-xs text-[#B5C7BF]">
                Add Co-Work desks, Pool sessions, Banquet enquiries, or Cafe
                tables to book them together.
              </p>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-[#F5C724]/20 bg-[#0f1e26]/80 p-4 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#F5C724]">
                      {item.facility}
                    </span>
                    <h3 className="text-sm font-bold text-[#F4F6F5]">
                      {item.title}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    className="rounded-lg p-1.5 text-[#B5C7BF] hover:bg-red-500/15 hover:text-red-300 cursor-pointer"
                    aria-label="Remove item"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="text-xs text-[#B5C7BF] space-y-0.5">
                  <div>{item.dateLabel}</div>
                  {item.slotLabel && <div>{item.slotLabel}</div>}
                  {item.quantityLabel && <div>{item.quantityLabel}</div>}
                </div>
                <div className="pt-1 flex items-center justify-between border-t border-white/10">
                  <span className="text-[11px] text-[#B5C7BF]">
                    {item.isEstimate ? "Estimate" : "Direct Rate"}
                  </span>
                  <span className="text-sm font-bold text-[#F5C724]">
                    ₹{item.amount.toLocaleString("en-IN")}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>

        {items.length > 0 && (
          <div className="border-t border-white/10 bg-[#0f1e26]/90 p-6 space-y-4">
            <div className="flex items-baseline justify-between">
              <span className="text-sm text-[#B5C7BF]">
                Combined Total (₹0.00 Fee)
              </span>
              <span className="text-2xl font-extrabold text-[#F5C724]">
                ₹{totalAmount.toLocaleString("en-IN")}
              </span>
            </div>
            <button
              type="button"
              onClick={handleCheckout}
              className="w-full rounded-full bg-[#F5C724] hover:bg-[#ffd644] py-3.5 text-sm font-bold text-[#081116] transition cursor-pointer"
            >
              Confirm Combined Tray
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
