"use client";

import React, { useMemo, useState } from "react";
import { Download, IndianRupee, ShieldCheck } from "lucide-react";
import { FinanceEntry } from "../layout/AdminTypes";

const SAMPLE_LEDGER: FinanceEntry[] = [
  {
    invoice_no: "INV-POR-2026-0142",
    facility: "Turf",
    customer_name: "Tirunelveli Strikers FC",
    hsn_sac: "999651",
    gross_amount: 3540,
    gst_rate: 18,
    net_taxable: 3000,
    cgst_amount: 270,
    sgst_amount: 270,
    payment_mode: "Razorpay",
    status: "Settled",
    date: "2026-12-14",
  },
  {
    invoice_no: "INV-POR-2026-0143",
    facility: "Pool",
    customer_name: "Arjun Krishnan",
    hsn_sac: "999651",
    gross_amount: 2832,
    gst_rate: 18,
    net_taxable: 2400,
    cgst_amount: 216,
    sgst_amount: 216,
    payment_mode: "UPI",
    status: "Settled",
    date: "2026-12-14",
  },
  {
    invoice_no: "INV-POR-2026-0144",
    facility: "Cafe",
    customer_name: "Team Booth #4",
    hsn_sac: "996331",
    gross_amount: 1260,
    gst_rate: 5,
    net_taxable: 1200,
    cgst_amount: 30,
    sgst_amount: 30,
    payment_mode: "UPI",
    status: "Settled",
    date: "2026-12-14",
  },
  {
    invoice_no: "INV-POR-2026-0145",
    facility: "Banquet",
    customer_name: "Meenakshi Sundaram",
    hsn_sac: "997212",
    gross_amount: 53100,
    gst_rate: 18,
    net_taxable: 45000,
    cgst_amount: 4050,
    sgst_amount: 4050,
    payment_mode: "Razorpay",
    status: "Pending",
    date: "2026-12-14",
  },
  {
    invoice_no: "INV-POR-2026-0146",
    facility: "Memberships",
    customer_name: "Karthik Raja (Gold Pass)",
    hsn_sac: "999651",
    gross_amount: 7670,
    gst_rate: 18,
    net_taxable: 6500,
    cgst_amount: 585,
    sgst_amount: 585,
    payment_mode: "Razorpay",
    status: "Settled",
    date: "2026-12-14",
  },
];

export default function FinanceGstPanel() {
  const [filter, setFilter] = useState("All");

  const filtered = useMemo(
    () =>
      filter === "All"
        ? SAMPLE_LEDGER
        : SAMPLE_LEDGER.filter((r) => r.facility === filter),
    [filter]
  );

  const totals = useMemo(() => {
    return filtered.reduce(
      (acc, r) => ({
        gross: acc.gross + r.gross_amount,
        taxable: acc.taxable + r.net_taxable,
        gst: acc.gst + r.cgst_amount + r.sgst_amount,
        cgst: acc.cgst + r.cgst_amount,
        sgst: acc.sgst + r.sgst_amount,
        pending: acc.pending + (r.status === "Pending" ? r.gross_amount : 0),
      }),
      { gross: 0, taxable: 0, gst: 0, cgst: 0, sgst: 0, pending: 0 }
    );
  }, [filtered]);

  const exportCsv = () => {
    const headers = [
      "Invoice No",
      "Facility",
      "Customer",
      "HSN/SAC",
      "Net Taxable",
      "GST %",
      "CGST",
      "SGST",
      "Gross",
      "Mode",
      "Status",
    ];
    const rows = filtered.map((r) => [
      r.invoice_no,
      r.facility,
      r.customer_name,
      r.hsn_sac,
      r.net_taxable,
      r.gst_rate,
      r.cgst_amount,
      r.sgst_amount,
      r.gross_amount,
      r.payment_mode,
      r.status,
    ]);
    const csv = [headers, ...rows].map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `porunai-gst-ledger-${filter.toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#F4F6F5]">
            Finance &amp; GST Ledger
          </h2>
          <p className="text-xs text-[#B5C7BF]">
            CGST / SGST split, HSN/SAC codes, Razorpay/UPI settlements &amp;
            one-click GST export.
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex items-center gap-2 rounded-full bg-[#F5C724] hover:bg-[#ffd644] px-4 py-2 text-xs font-bold text-[#081116] transition cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Export GST CSV</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="rounded-2xl border border-white/15 bg-[#081116]/80 p-4">
          <div className="text-[11px] text-[#B5C7BF]">Gross Revenue</div>
          <div className="mt-1 text-xl font-extrabold text-[#F5C724]">
            ₹{totals.gross.toLocaleString("en-IN")}
          </div>
        </div>
        <div className="rounded-2xl border border-white/15 bg-[#081116]/80 p-4">
          <div className="text-[11px] text-[#B5C7BF]">Net Taxable Value</div>
          <div className="mt-1 text-xl font-extrabold text-[#F4F6F5]">
            ₹{totals.taxable.toLocaleString("en-IN")}
          </div>
        </div>
        <div className="rounded-2xl border border-white/15 bg-[#081116]/80 p-4">
          <div className="text-[11px] text-[#B5C7BF]">
            Total GST (CGST+SGST)
          </div>
          <div className="mt-1 text-xl font-extrabold text-cyan-300">
            ₹{totals.gst.toLocaleString("en-IN")}
          </div>
          <div className="text-[10px] text-[#B5C7BF]">
            CGST ₹{totals.cgst} + SGST ₹{totals.sgst}
          </div>
        </div>
        <div className="rounded-2xl border border-white/15 bg-[#081116]/80 p-4">
          <div className="text-[11px] text-[#B5C7BF]">Pending Holds</div>
          <div className="mt-1 text-xl font-extrabold text-amber-300">
            ₹{totals.pending.toLocaleString("en-IN")}
          </div>
        </div>
        <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4">
          <div className="text-[11px] text-emerald-300 flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5" />
            Direct Zero-Fee Savings
          </div>
          <div className="mt-1 text-xl font-extrabold text-emerald-300">
            ₹4,280
          </div>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {["All", "Turf", "Pool", "Co-Work", "Banquet", "Cafe", "Memberships"].map(
          (f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                filter === f
                  ? "bg-[#F5C724] text-[#081116]"
                  : "border border-white/15 bg-[#0f1e26]/70 text-[#B5C7BF] hover:text-white"
              }`}
            >
              {f}
            </button>
          )
        )}
      </div>

      {/* Ledger Table */}
      <div className="overflow-x-auto rounded-3xl border border-white/15 bg-[#081116]/80">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-white/10 text-[#F5C724] uppercase tracking-wider">
            <tr>
              <th className="p-3.5">Invoice</th>
              <th className="p-3.5">Facility</th>
              <th className="p-3.5">Customer</th>
              <th className="p-3.5">HSN/SAC</th>
              <th className="p-3.5">Taxable</th>
              <th className="p-3.5">GST</th>
              <th className="p-3.5">Gross</th>
              <th className="p-3.5">Mode</th>
              <th className="p-3.5">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/10 text-[#F4F6F5]/90">
            {filtered.map((row) => (
              <tr key={row.invoice_no} className="hover:bg-white/5">
                <td className="p-3.5 font-mono text-[11px] text-[#F5C724]">
                  {row.invoice_no}
                </td>
                <td className="p-3.5 font-semibold">{row.facility}</td>
                <td className="p-3.5">{row.customer_name}</td>
                <td className="p-3.5 font-mono text-[11px]">{row.hsn_sac}</td>
                <td className="p-3.5">
                  ₹{row.net_taxable.toLocaleString("en-IN")}
                </td>
                <td className="p-3.5 text-cyan-300">
                  {row.gst_rate}% (₹{row.cgst_amount + row.sgst_amount})
                </td>
                <td className="p-3.5 font-bold">
                  ₹{row.gross_amount.toLocaleString("en-IN")}
                </td>
                <td className="p-3.5">{row.payment_mode}</td>
                <td className="p-3.5">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      row.status === "Settled"
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-amber-500/20 text-amber-300"
                    }`}
                  >
                    {row.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
