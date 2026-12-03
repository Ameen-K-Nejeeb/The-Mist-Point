import { useEffect, useMemo, useState } from "react";
import { RefreshCw, RotateCcw, Trash2 } from "lucide-react";
import api from "../../api";
import { formatApiError } from "../../utils/helpers";

export default function ShiftAuditPage() {
  const [shifts, setShifts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("CLOSED");
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const loadShifts = async () => {
    setLoading(true);
    try {
      const res = await api.get("/shifts/");
      setShifts(res.data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadShifts().catch(() => {});
  }, []);

  const handleDeleteShift = async (shift) => {
    const label = shift.staff_full_name || shift.staff_name || `Shift #${shift.id}`;
    if (!window.confirm(`Delete shift record for ${label} (ID #${shift.id})?`)) return;
    setFeedback({ type: "", text: "" });
    try {
      await api.delete(`/shifts/${shift.id}/`);
      setFeedback({ type: "success", text: `Deleted shift #${shift.id}.` });
      await loadShifts();
    } catch (err) {
      setFeedback({ type: "error", text: formatApiError(err, "Could not delete shift.") });
    }
  };

  const handleReopenShift = async (shift) => {
    if (!window.confirm(`Reopen shift #${shift.id} so staff can recount/re-submit?`)) return;
    setFeedback({ type: "", text: "" });
    try {
      await api.post(`/shifts/${shift.id}/reopen/`);
      setFeedback({ type: "success", text: `Reopened shift #${shift.id}.` });
      await loadShifts();
    } catch (err) {
      setFeedback({ type: "error", text: formatApiError(err, "Could not reopen shift.") });
    }
  };

  const closedShifts = useMemo(() => shifts.filter((s) => !s.is_open), [shifts]);

  const closedTotals = useMemo(() => {
    return closedShifts.reduce(
      (acc, s) => {
        const expected = Number(s.opening_cash || 0) + Number(s.expected_cash || 0);
        const declared = Number(s.declared_closing_cash ?? 0);
        acc.expected += expected;
        acc.declared += declared;
        acc.variance += declared - expected;
        return acc;
      },
      { expected: 0, declared: 0, variance: 0 }
    );
  }, [closedShifts]);

  const filtered = useMemo(() => {
    if (statusFilter === "OPEN") return shifts.filter((s) => s.is_open);
    if (statusFilter === "CLOSED") return closedShifts;
    return shifts;
  }, [shifts, closedShifts, statusFilter]);

  return (
    <div className="space-y-5">
      {feedback.text && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-semibold ${
            feedback.type === "error"
              ? "bg-red-950/70 border-red-500/40 text-red-200"
              : "bg-emerald-500/15 border-emerald-500/35 text-emerald-200"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Closed Shifts Audit Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-4">
          <div className="text-xs text-[#9FB3AC]">Closed Shifts Expected Cash</div>
          <div className="text-xl font-extrabold mt-1">₹{closedTotals.expected.toFixed(2)}</div>
          <div className="text-[11px] text-[#9FB3AC] mt-0.5">
            Opening float + net cash sales across {closedShifts.length} closed shift(s)
          </div>
        </div>

        <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-4">
          <div className="text-xs text-[#9FB3AC]">Closed Shifts Declared Cash</div>
          <div className="text-xl font-extrabold text-[#D4AF37] mt-1">
            ₹{closedTotals.declared.toFixed(2)}
          </div>
          <div className="text-[11px] text-[#9FB3AC] mt-0.5">
            Physical cash counted by staff at blind close
          </div>
        </div>

        <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-4">
          <div className="text-xs text-[#9FB3AC]">Net Drawer Variance</div>
          <div
            className={`text-xl font-extrabold mt-1 ${
              closedTotals.variance === 0
                ? "text-emerald-300"
                : closedTotals.variance > 0
                ? "text-emerald-400"
                : "text-red-400"
            }`}
          >
            {closedTotals.variance > 0
              ? `+₹${closedTotals.variance.toFixed(2)}`
              : `₹${closedTotals.variance.toFixed(2)}`}
          </div>
          <div className="text-[11px] text-[#9FB3AC] mt-0.5">
            {closedTotals.variance === 0
              ? "All closed drawers balanced"
              : closedTotals.variance > 0
              ? "Net excess across closed shifts"
              : "Net shortage across closed shifts"}
          </div>
        </div>
      </div>

      {/* Audit Table */}
      <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-extrabold text-base">Shift Cash Audits</h2>
            <p className="text-xs text-[#9FB3AC]">
              Audit closed shifts by comparing expected drawer cash against declared cash.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {[
              { id: "CLOSED", label: `Closed (${closedShifts.length})` },
              { id: "OPEN", label: `Open (${shifts.length - closedShifts.length})` },
              { id: "ALL", label: `All (${shifts.length})` },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  statusFilter === st.id ? "bg-[#D4AF37] text-[#0B1F19]" : "bg-[#152822]"
                }`}
              >
                {st.label}
              </button>
            ))}
            <button
              type="button"
              onClick={loadShifts}
              className="p-2 rounded-lg bg-[#152822] border border-[#D4AF37]/30 text-[#D4AF37] cursor-pointer"
              title="Refresh"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-[#9FB3AC] border-b border-[#D4AF37]/20">
              <tr>
                <th className="py-2">Staff</th>
                <th>Opened / Closed</th>
                <th>Status</th>
                <th className="text-right">Opening Float</th>
                <th className="text-right">Cash Sales</th>
                <th className="text-right">UPI Sales</th>
                <th className="text-right">Expected Drawer</th>
                <th className="text-right">Declared Cash</th>
                <th className="text-right">Variance</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D4AF37]/10">
              {filtered.map((s) => {
                const opening = Number(s.opening_cash || 0);
                const cashSales = Number(s.expected_cash || 0);
                const upiSales = Number(s.expected_online || 0);
                const expectedDrawer = opening + cashSales;
                const declared =
                  !s.is_open &&
                  s.declared_closing_cash !== null &&
                  s.declared_closing_cash !== undefined
                    ? Number(s.declared_closing_cash)
                    : null;
                const variance = declared !== null ? declared - expectedDrawer : null;

                return (
                  <tr key={s.id}>
                    <td className="py-2.5 font-bold">
                      {s.staff_full_name || s.staff_name || `User #${s.staff}`}
                    </td>
                    <td className="text-[#9FB3AC]">
                      <div>In: {s.opened_at ? new Date(s.opened_at).toLocaleString() : "—"}</div>
                      <div>
                        Out: {s.closed_at ? new Date(s.closed_at).toLocaleString() : "Still Open"}
                      </div>
                    </td>
                    <td>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          s.is_open
                            ? "bg-amber-500/20 text-amber-300"
                            : "bg-emerald-500/20 text-emerald-300"
                        }`}
                      >
                        {s.is_open ? "OPEN" : "CLOSED"}
                      </span>
                    </td>
                    <td className="text-right">₹{opening.toFixed(2)}</td>
                    <td className="text-right text-amber-300 font-semibold">
                      ₹{cashSales.toFixed(2)}
                    </td>
                    <td className="text-right text-emerald-300 font-semibold">
                      ₹{upiSales.toFixed(2)}
                    </td>
                    <td className="text-right font-bold">₹{expectedDrawer.toFixed(2)}</td>
                    <td className="text-right font-bold text-[#D4AF37]">
                      {declared !== null ? `₹${declared.toFixed(2)}` : "Still Open"}
                    </td>
                    <td className="text-right font-extrabold">
                      {variance === null ? (
                        <span className="text-[#9FB3AC]">—</span>
                      ) : variance === 0 ? (
                        <span className="text-emerald-300">₹0.00 (Exact)</span>
                      ) : variance > 0 ? (
                        <span className="text-emerald-400">+₹{variance.toFixed(2)} (Excess)</span>
                      ) : (
                        <span className="text-red-400">₹{variance.toFixed(2)} (Short)</span>
                      )}
                    </td>
                    <td className="text-right space-x-1.5 whitespace-nowrap">
                      {!s.is_open && (
                        <button
                          type="button"
                          onClick={() => handleReopenShift(s)}
                          className="px-2.5 py-1 rounded bg-[#152822] hover:bg-[#1e3830] text-[#D4AF37] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          title="Reopen Shift"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Reopen
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteShift(s)}
                        className="px-2.5 py-1 rounded bg-red-950/70 hover:bg-red-900/80 text-red-200 border border-red-800/40 font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        Delete
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={10} className="py-6 text-center text-[#9FB3AC]">
                    No shifts match this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}