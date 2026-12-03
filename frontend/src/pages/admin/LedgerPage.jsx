import { useEffect, useState } from "react";
import { Edit3, Printer, Trash2, X } from "lucide-react";
import api from "../../api";
import ReceiptModal from "../../components/ReceiptModal.jsx";
import { formatApiError } from "../../utils/helpers";

export default function LedgerPage() {
  const [orders, setOrders] = useState([]);
  const [filterMode, setFilterMode] = useState("ALL");
  const [search, setSearch] = useState("");
  const [editingOrder, setEditingOrder] = useState(null);
  const [receiptModal, setReceiptModal] = useState({ order: null, type: "BILL" });
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const loadOrders = async () => {
    const res = await api.get("/orders/");
    setOrders(
      (res.data || []).map((o) => ({
        ...o,
        staff: o.cashier_name || "Staff",
        total_amount: Number(o.total_amount),
      }))
    );
  };

  useEffect(() => {
    loadOrders().catch(() => {});
  }, []);

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!editingOrder) return;
    setFeedback({ type: "", text: "" });
    try {
      await api.patch(`/orders/${editingOrder.id}/`, {
        payment_mode: editingOrder.payment_mode,
        status: editingOrder.status,
        total_amount: Number(editingOrder.total_amount),
      });
      setEditingOrder(null);
      setFeedback({ type: "success", text: "Ledger order updated." });
      await loadOrders();
    } catch (err) {
      setFeedback({ type: "error", text: formatApiError(err, "Could not update order.") });
    }
  };

  const handleDelete = async (order) => {
    if (!window.confirm(`Delete order #${order.bill_number} (₹${order.total_amount})?`)) return;
    setFeedback({ type: "", text: "" });
    try {
      await api.delete(`/orders/${order.id}/`);
      setFeedback({ type: "success", text: `Deleted #${order.bill_number}.` });
      await loadOrders();
    } catch (err) {
      setFeedback({ type: "error", text: formatApiError(err, "Could not delete order.") });
    }
  };

  const filtered = orders.filter((o) => {
    const matchesMode = filterMode === "ALL" || o.payment_mode === filterMode;
    const matchesSearch =
      !search.trim() ||
      o.bill_number.toLowerCase().includes(search.toLowerCase()) ||
      o.staff.toLowerCase().includes(search.toLowerCase());
    return matchesMode && matchesSearch;
  });

  return (
    <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-4">
      {feedback.text && (
        <div
          className={`p-3 rounded-xl border text-xs font-semibold ${
            feedback.type === "error"
              ? "bg-red-950/70 border-red-500/40 text-red-200"
              : "bg-emerald-500/15 border-emerald-500/35 text-emerald-200"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-extrabold text-base">Cash vs. Online Payment Ledger</h2>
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
              {mode}
            </button>
          ))}
          <input
            type="text"
            placeholder="Search bill or staff..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="text-[#9FB3AC] border-b border-[#D4AF37]/20">
            <tr>
              <th className="py-2">Bill #</th>
              <th>Staff</th>
              <th>Mode</th>
              <th>Status</th>
              <th className="text-right">Total (₹)</th>
              <th className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#D4AF37]/10">
            {filtered.map((o) => (
              <tr key={o.id}>
                <td className="py-2.5 font-mono font-bold">{o.bill_number}</td>
                <td>{o.staff}</td>
                <td>{o.payment_mode}</td>
                <td>{o.status}</td>
                <td className="text-right font-extrabold text-[#D4AF37]">₹{o.total_amount}</td>
                <td className="text-right space-x-1.5 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => setReceiptModal({ order: o, type: "BILL" })}
                    className="px-2.5 py-1 rounded bg-[#D4AF37] text-[#0B1F19] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Printer className="w-3 h-3" />
                    Receipt Slip
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingOrder({ ...o })}
                    className="px-2.5 py-1 rounded bg-[#152822] text-[#F7F3EB] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3 text-[#D4AF37]" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(o)}
                    className="px-2.5 py-1 rounded bg-red-950/70 text-red-200 border border-red-800/40 font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    Delete
                  </button>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="py-6 text-center text-[#9FB3AC]">
                  No matching bills found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {editingOrder && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleUpdate}
            className="bg-[#111615] border border-[#D4AF37]/40 rounded-2xl p-6 max-w-md w-full space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-base">Edit #{editingOrder.bill_number}</h3>
              <button type="button" onClick={() => setEditingOrder(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <select
                value={editingOrder.payment_mode}
                onChange={(e) => setEditingOrder({ ...editingOrder, payment_mode: e.target.value })}
                className="px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
              >
                <option value="CASH">CASH</option>
                <option value="ONLINE">ONLINE</option>
              </select>
              <select
                value={editingOrder.status}
                onChange={(e) => setEditingOrder({ ...editingOrder, status: e.target.value })}
                className="px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
              >
                <option value="COMPLETED">COMPLETED</option>
                <option value="VOID_PENDING">VOID_PENDING</option>
                <option value="VOIDED">VOIDED</option>
              </select>
            </div>
            <input
              type="number"
              required
              value={editingOrder.total_amount}
              onChange={(e) => setEditingOrder({ ...editingOrder, total_amount: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingOrder(null)}
                className="px-4 py-2 rounded-xl bg-[#152822] text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#D4AF37] text-[#0B1F19] text-xs font-extrabold cursor-pointer"
              >
                Save Order
              </button>
            </div>
          </form>
        </div>
      )}

      <ReceiptModal
        order={receiptModal.order}
        type={receiptModal.type}
        onClose={() => setReceiptModal({ order: null, type: "BILL" })}
      />
    </div>
  );
}