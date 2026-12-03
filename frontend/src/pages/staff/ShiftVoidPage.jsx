import { useEffect, useState } from "react";
import api from "../../api";

export default function ShiftVoidPage() {
  const [orders, setOrders] = useState([]);
  const [blindClosingCash, setBlindClosingCash] = useState("");
  const [shiftMsg, setShiftMsg] = useState("");
  const [voidForm, setVoidForm] = useState({
    order_ref: "",
    incident_type: "Counter Spillage / Breakage",
    reason: "",
  });

  useEffect(() => {
    api.get("/orders/").then((res) => setOrders(res.data || [])).catch(() => {});
  }, []);

  const handleBlindClose = async (e) => {
    e.preventDefault();
    const shiftsRes = await api.get("/shifts/");
    const openShift = (shiftsRes.data || []).find((s) => s.is_open);
    if (!openShift) {
      window.alert("No open shift found.");
      return;
    }
    await api.post(`/shifts/${openShift.id}/blind_close/`, {
      declared_closing_cash: blindClosingCash || "0",
    });
    setBlindClosingCash("");
    setShiftMsg("Shift blind-closed and submitted for Admin review.");
  };

  const handleVoidSubmit = async (e) => {
    e.preventDefault();
    const matched = orders.find(
      (o) =>
        o.bill_number.toLowerCase() === voidForm.order_ref.replace(/^#/, "").trim().toLowerCase()
    );
    if (!matched) {
      window.alert("Enter a valid Bill Number from recent orders.");
      return;
    }
    await api.post("/voids/", {
      order: matched.id,
      reason: `${voidForm.incident_type}: ${voidForm.reason.trim()}`,
    });
    setVoidForm({ order_ref: "", incident_type: "Counter Spillage / Breakage", reason: "" });
    window.alert("Void request submitted for Admin approval.");
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <form
        onSubmit={handleBlindClose}
        className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-4"
      >
        <h2 className="font-extrabold text-base">Blind Shift-Closing Cash Entry</h2>
        <p className="text-xs text-[#9FB3AC]">
          Enter physical cash counted in drawer. System totals remain hidden from staff.
        </p>
        <input
          type="number"
          required
          placeholder="Declared Drawer Cash (₹)"
          value={blindClosingCash}
          onChange={(e) => setBlindClosingCash(e.target.value)}
          className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-sm text-[#F7F3EB]"
        />
        {shiftMsg && (
          <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-200">
            {shiftMsg}
          </div>
        )}
        <button
          type="submit"
          className="w-full py-2.5 rounded-xl bg-[#D4AF37] text-[#0B1F19] font-extrabold text-xs cursor-pointer"
        >
          Submit Blind Shift Close
        </button>
      </form>

      <form
        onSubmit={handleVoidSubmit}
        className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-4"
      >
        <h2 className="font-extrabold text-base">Submit Void / Spillage Request</h2>
        <input
          type="text"
          required
          placeholder="Bill Number (e.g., PJB-1049)"
          value={voidForm.order_ref}
          onChange={(e) => setVoidForm({ ...voidForm, order_ref: e.target.value })}
          className="w-full px-3.5 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
        />
        <select
          value={voidForm.incident_type}
          onChange={(e) => setVoidForm({ ...voidForm, incident_type: e.target.value })}
          className="w-full px-3.5 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
        >
          <option value="Counter Spillage / Breakage">Counter Spillage / Breakage</option>
          <option value="Order Cancelled Before Prep">Order Cancelled Before Prep</option>
          <option value="Wrong Item Billed">Wrong Item Billed</option>
        </select>
        <textarea
          rows={3}
          required
          placeholder="Mandatory explanation for Admin..."
          value={voidForm.reason}
          onChange={(e) => setVoidForm({ ...voidForm, reason: e.target.value })}
          className="w-full px-3.5 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
        />
        <button
          type="submit"
          className="w-full py-2.5 rounded-xl bg-red-500/80 text-white font-bold text-xs cursor-pointer"
        >
          Send Void Request
        </button>
      </form>
    </div>
  );
}