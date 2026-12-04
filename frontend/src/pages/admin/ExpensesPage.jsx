import { useEffect, useMemo, useState } from "react";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Trash2,
  X,
} from "lucide-react";
import api from "../../api";
import { formatApiError } from "../../utils/helpers";

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function toLocalIsoDate(dateObj = new Date()) {
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, "0");
  const day = String(dateObj.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseIsoDate(isoDate) {
  const [y, m, d] = String(isoDate).split("-").map(Number);
  return new Date(y || 2026, (m || 1) - 1, d || 1);
}

function shiftIsoDate(isoDate, deltaDays) {
  const dt = parseIsoDate(isoDate);
  dt.setDate(dt.getDate() + deltaDays);
  return toLocalIsoDate(dt);
}

function getExpenseIsoDate(exp) {
  const raw = exp?.expense_date || exp?.date || exp?.created_at || "";
  if (!raw) return "";
  if (/^\d{4}-\d{2}-\d{2}/.test(String(raw))) {
    return String(raw).slice(0, 10);
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return "";
  return toLocalIsoDate(parsed);
}

function formatDisplayDate(isoDate) {
  if (!isoDate) return "All Dates";
  return parseIsoDate(isoDate).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatMonthTitle(year, monthIndex) {
  return new Date(year, monthIndex, 1).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
}

function formatMoney(val) {
  const num = Number(val || 0);
  return num.toLocaleString("en-IN", {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

export default function ExpensesPage() {
  const todayIso = useMemo(() => toLocalIsoDate(new Date()), []);
  const yesterdayIso = useMemo(() => shiftIsoDate(todayIso, -1), [todayIso]);

  const [expenses, setExpenses] = useState([]);
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [filterByDate, setFilterByDate] = useState(true);
  const [viewMode, setViewMode] = useState("day"); // "day" | "weekly" | "monthly"
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const dt = parseIsoDate(todayIso);
    return { year: dt.getFullYear(), month: dt.getMonth() };
  });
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
    setExpenses(Array.isArray(res.data) ? res.data : res.data?.results || []);
  };

  useEffect(() => {
    loadExpenses().catch(() => {});
  }, []);

  const totalsByDay = useMemo(() => {
    const map = new Map();
    for (const exp of expenses) {
      const iso = getExpenseIsoDate(exp);
      if (!iso) continue;
      const entry = map.get(iso) || { total: 0, count: 0, cash: 0, online: 0 };
      const amt = Number(exp.amount || 0);
      entry.total += amt;
      entry.count += 1;
      if ((exp.payment_mode || "").toUpperCase() === "ONLINE") {
        entry.online += amt;
      } else {
        entry.cash += amt;
      }
      map.set(iso, entry);
    }
    return map;
  }, [expenses]);

  const handleSelectDate = (iso) => {
    if (!iso) return;
    setSelectedDate(iso);
    setFilterByDate(true);
    const dt = parseIsoDate(iso);
    setCalendarMonth({ year: dt.getFullYear(), month: dt.getMonth() });
  };

  const handleShiftMonth = (deltaMonths) => {
    setCalendarMonth((prev) => {
      const next = new Date(prev.year, prev.month + deltaMonths, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!expenseForm.title.trim() || !expenseForm.amount) return;
    setFeedback({ type: "", text: "" });
    try {
      const payload = {
        category: expenseForm.category,
        title: expenseForm.title.trim(),
        payment_mode: expenseForm.payment_mode,
        amount: Number(expenseForm.amount),
        notes: expenseForm.notes.trim(),
      };
      if (filterByDate && selectedDate && selectedDate !== todayIso) {
        payload.expense_date = selectedDate;
      }

      await api.post("/expenses/", payload);
      setExpenseForm({
        category: "MILK",
        title: "",
        payment_mode: "CASH",
        amount: "",
        notes: "",
      });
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

  const activeRange = useMemo(() => {
    const anchorIso = selectedDate || todayIso;
    const anchorObj = parseIsoDate(anchorIso);

    if (viewMode === "day") {
      return {
        label: `Day: ${formatDisplayDate(anchorIso)}`,
        startIso: anchorIso,
        endIso: anchorIso,
      };
    }

    if (viewMode === "weekly") {
      // Sun-Sat week containing anchorObj
      const weekStart = new Date(anchorObj);
      weekStart.setDate(anchorObj.getDate() - anchorObj.getDay());
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekStart.getDate() + 6);
      const startIso = toLocalIsoDate(weekStart);
      const endIso = toLocalIsoDate(weekEnd);
      return {
        label: `Week: ${formatDisplayDate(startIso)} – ${formatDisplayDate(endIso)}`,
        startIso,
        endIso,
      };
    }

    // "monthly"
    const monthStart = new Date(anchorObj.getFullYear(), anchorObj.getMonth(), 1);
    const monthEnd = new Date(anchorObj.getFullYear(), anchorObj.getMonth() + 1, 0);
    const startIso = toLocalIsoDate(monthStart);
    const endIso = toLocalIsoDate(monthEnd);
    return {
      label: `Month: ${formatMonthTitle(anchorObj.getFullYear(), anchorObj.getMonth())}`,
      startIso,
      endIso,
    };
  }, [viewMode, selectedDate, todayIso]);

  const periodExpenses = useMemo(() => {
    return expenses.filter((exp) => {
      const iso = getExpenseIsoDate(exp);
      if (!iso) return false;
      return iso >= activeRange.startIso && iso <= activeRange.endIso;
    });
  }, [expenses, activeRange]);

  const tableExpenses = useMemo(() => {
    if (!filterByDate) return expenses;
    if (viewMode === "day") {
      return expenses.filter((exp) => getExpenseIsoDate(exp) === selectedDate);
    }
    return periodExpenses;
  }, [expenses, filterByDate, viewMode, selectedDate, periodExpenses]);

  const overviewStats = useMemo(() => {
    let total = 0;
    let cash = 0;
    let online = 0;

    for (const exp of periodExpenses) {
      const amt = Number(exp.amount || 0);
      total += amt;
      if ((exp.payment_mode || "").toUpperCase() === "ONLINE") {
        online += amt;
      } else {
        cash += amt;
      }
    }

    const days = [];
    const cur = parseIsoDate(activeRange.startIso);
    const end = parseIsoDate(activeRange.endIso);
    while (cur <= end) {
      const iso = toLocalIsoDate(cur);
      const info = totalsByDay.get(iso) || { total: 0, count: 0, cash: 0, online: 0 };
      days.push({
        iso,
        dayNum: cur.getDate(),
        weekday: WEEKDAY_LABELS[cur.getDay()],
        ...info,
      });
      cur.setDate(cur.getDate() + 1);
    }

    const maxDay = Math.max(1, ...days.map((d) => d.total));
    return { total, cash, online, count: periodExpenses.length, days, maxDay };
  }, [periodExpenses, activeRange, totalsByDay]);

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(calendarMonth.year, calendarMonth.month, 1);
    const lastOfMonth = new Date(calendarMonth.year, calendarMonth.month + 1, 0);
    const leadingBlanks = firstOfMonth.getDay();
    const totalDays = lastOfMonth.getDate();

    const cells = [];
    for (let i = 0; i < leadingBlanks; i += 1) {
      cells.push({ key: `blank-${i}`, iso: null, dayNum: null });
    }
    for (let d = 1; d <= totalDays; d += 1) {
      const iso = toLocalIsoDate(new Date(calendarMonth.year, calendarMonth.month, d));
      const daySummary = totalsByDay.get(iso) || { total: 0, count: 0 };
      cells.push({
        key: iso,
        iso,
        dayNum: d,
        total: daySummary.total,
        count: daySummary.count,
      });
    }
    return cells;
  }, [calendarMonth, totalsByDay]);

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

      {/* Day / Weekly / Monthly Expenses Overview */}
      <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-extrabold text-base">Expenses Overview</h2>
            <p className="text-[11px] text-[#9FB3AC]">{activeRange.label}</p>
          </div>

          <div className="inline-flex rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 p-1 gap-1">
            {[
              { id: "day", label: "Day" },
              { id: "weekly", label: "Weekly" },
              { id: "monthly", label: "Monthly" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setViewMode(tab.id);
                  setFilterByDate(true);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  viewMode === tab.id
                    ? "bg-[#D4AF37] text-[#0B1F19]"
                    : "text-[#9FB3AC] hover:text-[#F7F3EB]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-[#0B1F19] border border-[#D4AF37]/20 rounded-xl p-3.5">
            <div className="text-[11px] text-[#9FB3AC]">Total Spend</div>
            <div className="text-lg font-extrabold text-red-300 mt-0.5">
              ₹{formatMoney(overviewStats.total)}
            </div>
            <div className="text-[11px] text-[#9FB3AC] mt-0.5">
              {overviewStats.count} {overviewStats.count === 1 ? "entry" : "entries"}
            </div>
          </div>

          <div className="bg-[#0B1F19] border border-[#D4AF37]/20 rounded-xl p-3.5">
            <div className="text-[11px] text-[#9FB3AC]">Cash Spend</div>
            <div className="text-lg font-extrabold text-[#F7F3EB] mt-0.5">
              ₹{formatMoney(overviewStats.cash)}
            </div>
          </div>

          <div className="bg-[#0B1F19] border border-[#D4AF37]/20 rounded-xl p-3.5">
            <div className="text-[11px] text-[#9FB3AC]">Online Spend</div>
            <div className="text-lg font-extrabold text-[#D4AF37] mt-0.5">
              ₹{formatMoney(overviewStats.online)}
            </div>
          </div>
        </div>

        {/* Day-by-day strip for Weekly / Monthly overview */}
        {viewMode !== "day" && (
          <div className="space-y-2 pt-1">
            <div className="text-[11px] font-bold text-[#9FB3AC]">
              {viewMode === "weekly" ? "7-Day Breakdown" : "Daily Breakdown"} (click any day to view its expenses)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2 max-h-48 overflow-y-auto pr-1">
              {overviewStats.days.map((d) => {
                const isSelected = filterByDate && d.iso === selectedDate;
                const barPct = d.total > 0 ? Math.max(12, Math.round((d.total / overviewStats.maxDay) * 100)) : 0;
                return (
                  <button
                    key={d.iso}
                    type="button"
                    onClick={() => {
                      handleSelectDate(d.iso);
                      setViewMode("day");
                    }}
                    className={`p-2 rounded-xl border text-left transition cursor-pointer ${
                      isSelected
                        ? "bg-[#182e27] border-[#D4AF37]"
                        : "bg-[#0B1F19]/80 border-[#D4AF37]/15 hover:border-[#D4AF37]/40"
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] text-[#9FB3AC]">
                      <span>{d.weekday}</span>
                      <span className="font-bold text-[#F7F3EB]">{d.dayNum}</span>
                    </div>
                    <div className="text-xs font-extrabold text-red-300 mt-1">
                      ₹{formatMoney(d.total)}
                    </div>
                    <div className="w-full h-1 bg-[#111615] rounded-full overflow-hidden mt-1.5">
                      <div
                        className="h-full bg-[#D4AF37] rounded-full"
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Interactive Calendar BEFORE Log Shop Expense Form */}
        <div className="lg:col-span-4 space-y-4 h-fit">
          <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-extrabold text-base flex items-center gap-2">
                <CalendarIcon className="w-4 h-4 text-[#D4AF37]" />
                Expense Calendar
              </h2>
              <button
                type="button"
                onClick={() => setFilterByDate((prev) => !prev)}
                className="text-[11px] font-bold text-[#D4AF37] hover:underline cursor-pointer"
              >
                {filterByDate ? "Show All" : "Filter Active"}
              </button>
            </div>

            {/* Quick shortcuts */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  handleSelectDate(todayIso);
                  setViewMode("day");
                }}
                className={`py-1.5 px-2.5 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                  filterByDate && viewMode === "day" && selectedDate === todayIso
                    ? "bg-[#D4AF37] text-[#0B1F19] border-[#D4AF37]"
                    : "bg-[#0B1F19] text-[#F7F3EB] border-[#D4AF37]/25 hover:border-[#D4AF37]/60"
                }`}
              >
                Today ({formatDisplayDate(todayIso).replace(/^[A-Za-z]+,\s*/, "")})
              </button>
              <button
                type="button"
                onClick={() => {
                  handleSelectDate(yesterdayIso);
                  setViewMode("day");
                }}
                className={`py-1.5 px-2.5 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                  filterByDate && viewMode === "day" && selectedDate === yesterdayIso
                    ? "bg-[#D4AF37] text-[#0B1F19] border-[#D4AF37]"
                    : "bg-[#0B1F19] text-[#F7F3EB] border-[#D4AF37]/25 hover:border-[#D4AF37]/60"
                }`}
              >
                Yesterday ({formatDisplayDate(yesterdayIso).replace(/^[A-Za-z]+,\s*/, "")})
              </button>
            </div>

            {/* Month switcher */}
            <div className="flex items-center justify-between bg-[#0B1F19] border border-[#D4AF37]/20 rounded-xl px-3 py-2">
              <button
                type="button"
                onClick={() => handleShiftMonth(-1)}
                className="p-1 rounded-lg hover:bg-[#152822] text-[#D4AF37] cursor-pointer"
                title="Previous Month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-extrabold text-[#F7F3EB]">
                {formatMonthTitle(calendarMonth.year, calendarMonth.month)}
              </span>
              <button
                type="button"
                onClick={() => handleShiftMonth(1)}
                className="p-1 rounded-lg hover:bg-[#152822] text-[#D4AF37] cursor-pointer"
                title="Next Month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* 7-column calendar grid */}
            <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-[#9FB3AC]">
              {WEEKDAY_LABELS.map((wd) => (
                <div key={wd} className="py-1">
                  {wd}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {calendarCells.map((cell) => {
                if (!cell.iso) {
                  return <div key={cell.key} className="h-11 rounded-lg" />;
                }
                const isSelected = filterByDate && cell.iso === selectedDate;
                const isToday = cell.iso === todayIso;
                return (
                  <button
                    key={cell.key}
                    type="button"
                    onClick={() => {
                      handleSelectDate(cell.iso);
                      setViewMode("day");
                    }}
                    className={`h-11 rounded-lg p-1 flex flex-col items-center justify-between border text-center transition cursor-pointer ${
                      isSelected
                        ? "bg-[#D4AF37] text-[#0B1F19] border-[#D4AF37] font-extrabold"
                        : isToday
                        ? "bg-[#182e27] text-[#F7F3EB] border-[#D4AF37]/60"
                        : "bg-[#0B1F19] text-[#F7F3EB] border-[#D4AF37]/15 hover:border-[#D4AF37]/45"
                    }`}
                  >
                    <span className="text-[11px] leading-none mt-0.5">{cell.dayNum}</span>
                    {cell.total > 0 ? (
                      <span
                        className={`text-[9px] leading-none truncate max-w-full font-bold ${
                          isSelected ? "text-[#0B1F19]" : "text-red-300"
                        }`}
                      >
                        ₹{formatMoney(cell.total)}
                      </span>
                    ) : (
                      <span className="text-[9px] leading-none opacity-30">·</span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="text-[11px] text-[#9FB3AC] pt-0.5">
              Selected:{" "}
              <span className="text-[#F7F3EB] font-bold">
                {filterByDate ? activeRange.label : "All Expenses"}
              </span>
            </div>
          </div>

          <form
            onSubmit={handleAdd}
            className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-3"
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
        </div>

        {/* Right Column: Expenses Table */}
        <div className="lg:col-span-8 bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 overflow-x-auto h-fit">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="font-extrabold text-base">
              Recorded Expenses ({tableExpenses.length})
              {filterByDate ? ` — ${activeRange.label}` : ""}
            </h2>
            <span className="text-xs font-bold text-red-300">
              Total: ₹
              {formatMoney(
                tableExpenses.reduce((sum, item) => sum + Number(item.amount || 0), 0)
              )}
            </span>
          </div>

          <table className="w-full text-xs text-left">
            <thead className="text-[#9FB3AC] border-b border-[#D4AF37]/20">
              <tr>
                <th className="py-2">Date</th>
                <th>Category</th>
                <th>Item / Supplier</th>
                <th>Mode</th>
                <th className="text-right">Amount (₹)</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D4AF37]/10">
              {tableExpenses.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-[#9FB3AC]">
                    No expenses recorded for{" "}
                    {filterByDate ? activeRange.label : "this filter"}.
                  </td>
                </tr>
              ) : (
                tableExpenses.map((exp) => {
                  const expDate = getExpenseIsoDate(exp);
                  return (
                    <tr key={exp.id}>
                      <td className="py-2.5 text-[#9FB3AC] whitespace-nowrap">
                        {expDate || "—"}
                      </td>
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
                  );
                })
              )}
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