import { useEffect, useState } from "react";
import api from "../../api";
import ReceiptModal from "../../components/ReceiptModal.jsx";

export default function KotPage({ blePrinter, onBlePrint }) {
  const [orders, setOrders] = useState([]);
  const [filterMode, setFilterMode] = useState("ALL");
  const [search, setSearch] = useState("");
  const [receiptModal, setReceiptModal] = useState({ order: null, type: "BILL" });

  useEffect(() => {
    api.get("/orders/").then((res) => setOrders(res.data || [])).catch(() => {});
  }, []);

  const filteredOrders = orders.filter((o) => {
    const matchesMode = filterMode === "ALL" || o.payment_mode === filterMode;
    const matchesSearch =
      !search.trim() ||
      String(o.bill_number || "").toLowerCase().includes(search.toLowerCase()) ||
      String(o.payment_mode || "").toLowerCase().includes(search.toLowerCase());
    return matchesMode && matchesSearch;
  });

  return (
    <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-extrabold text-base">Recent Bills &amp; 58mm Slip Preview</h2>
        <div className="flex flex-wrap items-center gap-2">
          {["ALL", "ONLINE", "CASH"].map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setFilterMode(mode)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                filterMode === mode ? "bg-[#D4AF37] text-[#0B1F19]" : "bg-[#152822]"
              }`}
            >
              {mode === "ALL" ? "All" : mode === "ONLINE" ? "Online" : "Cash"}
            </button>
          ))}
          <input
            type="text"
            placeholder="Search bill number..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
          />
        </div>
      </div>

      <div className="space-y-2.5">
        {filteredOrders.map((o) => (
          <div
            key={o.id}
            className="flex flex-wrap items-center justify-between gap-2 bg-[#0B1F19] border border-[#D4AF37]/20 rounded-xl p-3 text-xs"
          >
            <div>
              <span className="font-bold">#{o.bill_number}</span> •{" "}
              <span className="text-[#D4AF37]">₹{o.total_amount}</span> • {o.payment_mode}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setReceiptModal({ order: o, type: "KOT" })}
                className="px-3 py-1.5 rounded-lg bg-[#152822] font-bold cursor-pointer"
              >
                KOT Slip
              </button>
              <button
                type="button"
                onClick={() => setReceiptModal({ order: o, type: "BILL" })}
                className="px-3 py-1.5 rounded-lg bg-[#D4AF37] text-[#0B1F19] font-bold cursor-pointer"
              >
                Receipt Slip
              </button>
            </div>
          </div>
        ))}
        {filteredOrders.length === 0 && (
          <div className="py-6 text-center text-xs text-[#9FB3AC]">
            No matching bills found.
          </div>
        )}
      </div>

      <ReceiptModal
        order={receiptModal.order}
        type={receiptModal.type}
        blePrinter={blePrinter}
        onBlePrint={onBlePrint}
        onClose={() => setReceiptModal({ order: null, type: "BILL" })}
      />
    </div>
  );
}