import { useEffect, useState } from "react";
import { Edit3, Trash2, X } from "lucide-react";
import api from "../../api";
import { formatApiError } from "../../utils/helpers";

export default function ExpensesPage() {
  const [expenses, setExpenses] = useState([]);
  const [expenseForm, setExpenseForm] = useState({
    category: "MILK",
    title: "",
    payment_mode: "CASH",
    amount: "",
    notes: "",
  });
  const [editingExpense, setEditingExpense] = useState(null);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const loadExpenses = async () => {
    const res = await api.get("/expenses/");
    setExpenses(res.data || []);
  };

  useEffect(() => {
    loadExpenses().catch(() => {});
  }, []);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!expenseForm.title.trim() || !expenseForm.amount) return;
    setFeedback({ type: "", text: "" });
    try {
      await api.post("/expenses/", {
        category: expenseForm.category,
        title: expenseForm.title.trim(),
        payment_mode: expenseForm.payment_mode,
        amount: Number(expenseForm.amount),
        notes: expenseForm.notes.trim(),
      });
      setExpenseForm({ category: "MILK", title: "", payment_mode: "CASH", amount: "", notes: "" });
      setFeedback({ type: "success", text: "Expense recorded." });
      await loadExpenses();
    } catch (err) {
      setFeedback({ type: "error", text: formatApiError(err, "Could not save expense.") });
    }
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!editingExpense) return;
    setFeedback({ type: "", text: "" });
    try {
      await api.patch(`/expenses/${editingExpense.id}/`, {
        category: editingExpense.category,
        title: editingExpense.title.trim(),
        payment_mode: editingExpense.payment_mode,
        amount: Number(editingExpense.amount),
        notes: (editingExpense.notes || "").trim(),
      });
      setEditingExpense(null);
      setFeedback({ type: "success", text: "Expense updated." });
      await loadExpenses();
    } catch (err) {
      setFeedback({ type: "error", text: formatApiError(err, "Could not update expense.") });
    }
  };

  const handleDelete = async (exp) => {
    if (!window.confirm(`Delete expense "${exp.title}" (₹${exp.amount})?`)) return;
    setFeedback({ type: "", text: "" });
    try {
      await api.delete(`/expenses/${exp.id}/`);
      setFeedback({ type: "success", text: "Expense deleted." });
      await loadExpenses();
    } catch (err) {
      setFeedback({ type: "error", text: formatApiError(err, "Could not delete expense.") });
    }
  };

  return (
    <div className="space-y-4">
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleAdd}
          className="lg:col-span-4 bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-3 h-fit"
        >
          <h2 className="font-extrabold text-base">Log Shop Expense</h2>
          <select
            value={expenseForm.category}
            onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
          >
            <option value="MILK">Daily Milk &amp; Dairy</option>
            <option value="PULP">Fruit Pulp &amp; Fresh Fruits</option>
            <option value="SUGAR">Sugar &amp; Sweeteners</option>
            <option value="BAKERY">Bakery Ingredients</option>
            <option value="PACKAGING">Cups, Straws &amp; Boxes</option>
            <option value="OPS">Gas, Solar &amp; Shop Ops</option>
          </select>
          <input
            type="text"
            required
            placeholder="e.g., 24L Milk or 10kg Passionfruit Pulp"
            value={expenseForm.title}
            onChange={(e) => setExpenseForm({ ...expenseForm, title: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={expenseForm.payment_mode}
              onChange={(e) => setExpenseForm({ ...expenseForm, payment_mode: e.target.value })}
              className="px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
            >
              <option value="CASH">Cash</option>
              <option value="ONLINE">Online</option>
            </select>
            <input
              type="number"
              required
              placeholder="Amount (₹)"
              value={expenseForm.amount}
              onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })}
              className="px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
            />
          </div>
          <input
            type="text"
            placeholder="Optional note / receipt ref"
            value={expenseForm.notes}
            onChange={(e) => setExpenseForm({ ...expenseForm, notes: e.target.value })}
            className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
          />
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-[#D4AF37] text-[#0B1F19] font-extrabold text-xs cursor-pointer"
          >
            Save Expense
          </button>
        </form>

        <div className="lg:col-span-8 bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 overflow-x-auto">
          <h2 className="font-extrabold text-base mb-3">
            Recorded Expenses ({expenses.length})
          </h2>
          <table className="w-full text-xs text-left">
            <thead className="text-[#9FB3AC] border-b border-[#D4AF37]/20">
              <tr>
                <th className="py-2">Category</th>
                <th>Item / Supplier</th>
                <th>Mode</th>
                <th className="text-right">Amount (₹)</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D4AF37]/10">
              {expenses.map((exp) => (
                <tr key={exp.id}>
                  <td className="py-2.5 font-bold text-[#D4AF37]">{exp.category}</td>
                  <td>{exp.title}</td>
                  <td>{exp.payment_mode}</td>
                  <td className="text-right font-bold text-red-300">₹{exp.amount}</td>
                  <td className="text-right space-x-1.5 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setEditingExpense({ ...exp })}
                      className="px-2.5 py-1 rounded bg-[#152822] hover:bg-[#1e3830] text-[#F7F3EB] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3 text-[#D4AF37]" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(exp)}
                      className="px-2.5 py-1 rounded bg-red-950/70 hover:bg-red-900/80 text-red-200 border border-red-800/40 font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {editingExpense && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleUpdate}
            className="bg-[#111615] border border-[#D4AF37]/40 rounded-2xl p-6 max-w-md w-full space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-base">Edit Expense</h3>
              <button
                type="button"
                onClick={() => setEditingExpense(null)}
                className="p-1 rounded-lg bg-[#152822] text-[#9FB3AC] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <select
              value={editingExpense.category}
              onChange={(e) => setEditingExpense({ ...editingExpense, category: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
            >
              <option value="MILK">Daily Milk &amp; Dairy</option>
              <option value="PULP">Fruit Pulp &amp; Fresh Fruits</option>
              <option value="SUGAR">Sugar &amp; Sweeteners</option>
              <option value="BAKERY">Bakery Ingredients</option>
              <option value="PACKAGING">Cups, Straws &amp; Boxes</option>
              <option value="OPS">Gas, Solar &amp; Shop Ops</option>
            </select>
            <input
              type="text"
              required
              value={editingExpense.title}
              onChange={(e) => setEditingExpense({ ...editingExpense, title: e.target.value })}
              className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={editingExpense.payment_mode}
                onChange={(e) =>
                  setEditingExpense({ ...editingExpense, payment_mode: e.target.value })
                }
                className="px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
              >
                <option value="CASH">Cash</option>
                <option value="ONLINE">Online</option>
              </select>
              <input
                type="number"
                required
                value={editingExpense.amount}
                onChange={(e) => setEditingExpense({ ...editingExpense, amount: e.target.value })}
                className="px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingExpense(null)}
                className="px-4 py-2 rounded-xl bg-[#152822] text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#D4AF37] text-[#0B1F19] text-xs font-extrabold cursor-pointer"
              >
                Update Expense
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}