import { useEffect, useState } from "react";
import api from "../../api";
import { formatApiError } from "../../utils/helpers";

export default function ShiftVoidPage() {
  const [orders, setOrders] = useState([]);
  const [latestShift, setLatestShift] = useState(null);
  const [blindClosingCash, setBlindClosingCash] = useState("");
  const [shiftMsg, setShiftMsg] = useState({ type: "", text: "" });
  const [voidForm, setVoidForm] = useState({
    order_ref: "",
    incident_type: "Counter Spillage / Breakage",
    reason: "",
  });

  const loadShiftsAndOrders = async () => {
    const [ordersRes, shiftsRes] = await Promise.all([api.get("/orders/"), api.get("/shifts/")]);
    setOrders(ordersRes.data || []);
    const list = shiftsRes.data || [];
    const target = list.find((s) => s.is_open) || list[0] || null;
    setLatestShift(target);
  };

  useEffect(() => {
    loadShiftsAndOrders().catch(() => {});
  }, []);

  const handleBlindCloseOrResubmit = async (e) => {
    e.preventDefault();
    setShiftMsg({ type: "", text: "" });

    if (!latestShift) {
      setShiftMsg({ type: "error", text: "No shift record found to close or re-submit." });
      return;
    }

    const isResubmit = !latestShift.is_open;
    if (
      isResubmit &&
      !window.confirm(
        `Re-submit blind closing cash (₹${blindClosingCash || 0}) for already-closed Shift #${latestShift.id}?`
      )
    ) {
      return;
    }

    try {
      await api.post(`/shifts/${latestShift.id}/blind_close/`, {
        declared_closing_cash: blindClosingCash || "0",
      });
      setBlindClosingCash("");
      setShiftMsg({
        type: "success",
        text: isResubmit
          ? `Re-submitted blind closing cash for Shift #${latestShift.id}.`
          : `Shift #${latestShift.id} blind-closed and submitted for Admin review.`,
      });
      await loadShiftsAndOrders();
    } catch (err) {
      setShiftMsg({
        type: "error",
        text: formatApiError(err, "Could not submit blind shift close."),
      });
    }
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

  const isAlreadyClosed = latestShift && !latestShift.is_open;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <form
        onSubmit={handleBlindCloseOrResubmit}
        className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-extrabold text-base">
            {isAlreadyClosed ? "Re-Submit Blind Shift Close" : "Blind Shift-Closing Cash Entry"}
          </h2>
          {latestShift && (
            <span
              className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold ${
                latestShift.is_open
                  ? "bg-amber-500/20 text-amber-300"
                  : "bg-emerald-500/20 text-emerald-300"
              }`}
            >
              Shift #{latestShift.id} • {latestShift.is_open ? "OPEN" : "CLOSED"}
            </span>
          )}
        </div>

        <p className="text-xs text-[#9FB3AC]">
          Enter physical cash counted in drawer. System totals remain hidden from staff.
          {isAlreadyClosed &&
            " This shift is already closed—submitting again updates the declared cash count for Admin audit."}
        </p>

        <input
          type="number"
          required
          placeholder="Declared Drawer Cash (₹)"
          value={blindClosingCash}
          onChange={(e) => setBlindClosingCash(e.target.value)}
          className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-sm text-[#F7F3EB]"
        />

        {shiftMsg.text && (
          <div
            className={`p-3 rounded-xl border text-xs ${
              shiftMsg.type === "error"
                ? "bg-red-950/70 border-red-500/40 text-red-200"
                : "bg-emerald-500/15 border-emerald-500/30 text-emerald-200"
            }`}
          >
            {shiftMsg.text}
          </div>
        )}

        <button
          type="submit"
          className="w-full py-2.5 rounded-xl bg-[#D4AF37] text-[#0B1F19] font-extrabold text-xs cursor-pointer"
        >
          {isAlreadyClosed ? "Re-Submit Blind Close" : "Submit Blind Shift Close"}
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