import { useEffect, useMemo, useState } from "react";
import {
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  RotateCcw,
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

function getShiftIsoDate(shift) {
  const raw = shift?.opened_at || shift?.closed_at || "";
  if (!raw) return "";
  if (/^\d{4}-\d{2}-\d{2}/.test(String(raw))) {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) {
      return toLocalIsoDate(parsed);
    }
    return String(raw).slice(0, 10);
  }
  return "";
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

export default function ShiftAuditPage() {
  const todayIso = useMemo(() => toLocalIsoDate(new Date()), []);
  const yesterdayIso = useMemo(() => shiftIsoDate(todayIso, -1), [todayIso]);

  const [shifts, setShifts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [viewMode, setViewMode] = useState("monthly"); // "day" | "weekly" | "monthly"
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [filterByDate, setFilterByDate] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const dt = parseIsoDate(todayIso);
    return { year: dt.getFullYear(), month: dt.getMonth() };
  });
  const [closingShift, setClosingShift] = useState(null);
  const [declaredCashInput, setDeclaredCashInput] = useState("");
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const loadShifts = async () => {
    setLoading(true);
    try {
      const res = await api.get("/shifts/");
      setShifts(Array.isArray(res.data) ? res.data : res.data?.results || []);
    } catch (err) {
      setFeedback({
        type: "error",
        text: formatApiError(err, "Could not load shifts."),
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadShifts();
  }, []);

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

  const openCloseModal = (shift) => {
    const expectedDrawer =
      Number(shift.opening_cash || 0) + Number(shift.expected_cash || 0);
    setClosingShift(shift);
    setDeclaredCashInput(
      shift.declared_closing_cash !== null && shift.declared_closing_cash !== undefined
        ? String(shift.declared_closing_cash)
        : expectedDrawer.toFixed(2)
    );
  };

  const handleConfirmCloseShift = async (e) => {
    e.preventDefault();
    if (!closingShift) return;
    const shiftId = closingShift.id;
    setFeedback({ type: "", text: "" });
    setBusyId(shiftId);
    try {
      await api.post(`/shifts/${shiftId}/blind_close/`, {
        declared_closing_cash: Number(declaredCashInput || 0),
      });
      setClosingShift(null);
      setDeclaredCashInput("");
      setFeedback({ type: "success", text: `Closed shift #${shiftId}.` });
      await loadShifts();
    } catch (err) {
      setFeedback({
        type: "error",
        text: formatApiError(err, "Could not close shift."),
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteShift = async (shift) => {
    const label = shift.staff_full_name || shift.staff_name || `Shift #${shift.id}`;
    if (!window.confirm(`Delete shift record for ${label} (ID #${shift.id})?`)) return;
    setFeedback({ type: "", text: "" });
    setBusyId(shift.id);
    try {
      await api.delete(`/shifts/${shift.id}/`);
      setShifts((prev) => prev.filter((item) => item.id !== shift.id));
      setFeedback({ type: "success", text: `Deleted shift #${shift.id}.` });
      await loadShifts();
    } catch (err) {
      setFeedback({
        type: "error",
        text: formatApiError(
          err,
          "Could not delete shift. Shifts linked to orders cannot be deleted."
        ),
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleReopenShift = async (shift) => {
    if (!window.confirm(`Reopen shift #${shift.id} so staff can recount/re-submit?`)) return;
    setFeedback({ type: "", text: "" });
    setBusyId(shift.id);
    try {
      await api.post(`/shifts/${shift.id}/reopen/`);
      setFeedback({ type: "success", text: `Reopened shift #${shift.id}.` });
      await loadShifts();
    } catch (err) {
      setFeedback({ type: "error", text: formatApiError(err, "Could not reopen shift.") });
    } finally {
      setBusyId(null);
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

  const shiftsByDay = useMemo(() => {
    const map = new Map();
    for (const s of shifts) {
      const iso = getShiftIsoDate(s);
      if (!iso) continue;
      const entry = map.get(iso) || {
        count: 0,
        openCount: 0,
        closedCount: 0,
        cashSales: 0,
        upiSales: 0,
      };
      entry.count += 1;
      if (s.is_open) entry.openCount += 1;
      else entry.closedCount += 1;
      entry.cashSales += Number(s.expected_cash || 0);
      entry.upiSales += Number(s.expected_online || 0);
      map.set(iso, entry);
    }
    return map;
  }, [shifts]);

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
      const info = shiftsByDay.get(iso) || {
        count: 0,
        openCount: 0,
        closedCount: 0,
        cashSales: 0,
        upiSales: 0,
      };
      cells.push({
        key: iso,
        iso,
        dayNum: d,
        ...info,
      });
    }
    return cells;
  }, [calendarMonth, shiftsByDay]);

  const periodShifts = useMemo(() => {
    if (!filterByDate) return shifts;
    return shifts.filter((s) => {
      const iso = getShiftIsoDate(s);
      if (!iso) return false;
      return iso >= activeRange.startIso && iso <= activeRange.endIso;
    });
  }, [shifts, filterByDate, activeRange]);

  const closedShifts = useMemo(
    () => periodShifts.filter((s) => !s.is_open),
    [periodShifts]
  );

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
    if (statusFilter === "OPEN") return periodShifts.filter((s) => s.is_open);
    if (statusFilter === "CLOSED") return periodShifts.filter((s) => !s.is_open);
    return periodShifts;
  }, [periodShifts, statusFilter]);

  const rangeDays = useMemo(() => {
    const days = [];
    const cur = parseIsoDate(activeRange.startIso);
    const end = parseIsoDate(activeRange.endIso);
    while (cur <= end) {
      const iso = toLocalIsoDate(cur);
      const info = shiftsByDay.get(iso) || {
        count: 0,
        openCount: 0,
        closedCount: 0,
        cashSales: 0,
        upiSales: 0,
      };
      days.push({
        iso,
        dayNum: cur.getDate(),
        weekday: WEEKDAY_LABELS[cur.getDay()],
        ...info,
      });
      cur.setDate(cur.getDate() + 1);
    }
    return days;
  }, [activeRange, shiftsByDay]);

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
            Physical cash counted at shift close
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

      {/* Calendar + Period Overview + Audit Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Shift Calendar */}
        <div className="lg:col-span-4 bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-3 h-fit">
          <div className="flex items-center justify-between">
            <h2 className="font-extrabold text-base flex items-center gap-2">
              <CalendarIcon className="w-4 h-4 text-[#D4AF37]" />
              Shift Calendar
            </h2>
            <button
              type="button"
              onClick={() => setFilterByDate((prev) => !prev)}
              className="text-[11px] font-bold text-[#D4AF37] hover:underline cursor-pointer"
            >
              {filterByDate ? "Show All Shifts" : "Filter By Date"}
            </button>
          </div>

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
                  {cell.count > 0 ? (
                    <span
                      className={`text-[9px] leading-none font-bold ${
                        isSelected ? "text-[#0B1F19]" : "text-emerald-300"
                      }`}
                    >
                      {cell.count} {cell.count === 1 ? "shift" : "shifts"}
                    </span>
                  ) : (
                    <span className="text-[9px] leading-none opacity-30">·</span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="text-[11px] text-[#9FB3AC] pt-0.5">
            Scope:{" "}
            <span className="text-[#F7F3EB] font-bold">
              {filterByDate ? activeRange.label : "All Dates"}
            </span>
          </div>
        </div>

        {/* Right Column: Day / Weekly / Monthly Audit Table */}
        <div className="lg:col-span-8 bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-4 h-fit">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-extrabold text-base">Shift Cash Audits</h2>
              <p className="text-xs text-[#9FB3AC]">
                {filterByDate ? activeRange.label : "Showing all shift records"}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg bg-[#0B1F19] border border-[#D4AF37]/25 p-0.5 gap-0.5">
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
                    className={`px-2.5 py-1 rounded-md text-xs font-bold cursor-pointer ${
                      filterByDate && viewMode === tab.id
                        ? "bg-[#D4AF37] text-[#0B1F19]"
                        : "text-[#9FB3AC] hover:text-[#F7F3EB]"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {[
                {
                  id: "CLOSED",
                  label: `Closed (${periodShifts.filter((s) => !s.is_open).length})`,
                },
                {
                  id: "OPEN",
                  label: `Open (${periodShifts.filter((s) => s.is_open).length})`,
                },
                { id: "ALL", label: `All (${periodShifts.length})` },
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

          {filterByDate && viewMode !== "day" && (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2 max-h-40 overflow-y-auto pr-1">
              {rangeDays.map((d) => {
                const isSelected = d.iso === selectedDate;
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
                    <div className="flex items-center justify-between text-[10px] text-[#9FB3AC]">
                      <span>{d.weekday}</span>
                      <span className="font-bold text-[#F7F3EB]">{d.dayNum}</span>
                    </div>
                    <div className="text-[11px] font-bold text-emerald-300 mt-1">
                      {d.count} {d.count === 1 ? "shift" : "shifts"}
                    </div>
                    <div className="text-[10px] text-[#9FB3AC] truncate">
                      ₹{(d.cashSales + d.upiSales).toFixed(0)} sales
                    </div>
                  </button>
                );
              })}
            </div>
          )}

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
                  const isBusy = busyId === s.id;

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
                        {s.is_open ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => openCloseModal(s)}
                            className="px-2.5 py-1 rounded bg-emerald-950/80 hover:bg-emerald-900/80 disabled:opacity-50 text-emerald-300 border border-emerald-700/40 font-semibold inline-flex items-center gap-1 cursor-pointer"
                            title="Close Shift"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            Close
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleReopenShift(s)}
                            className="px-2.5 py-1 rounded bg-[#152822] hover:bg-[#1e3830] disabled:opacity-50 text-[#D4AF37] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            title="Reopen Shift"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Reopen
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDeleteShift(s)}
                          className="px-2.5 py-1 rounded bg-red-950/70 hover:bg-red-900/80 disabled:opacity-50 text-red-200 border border-red-800/40 font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          {isBusy ? "Working..." : "Delete"}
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

      {/* Admin Close Shift Modal */}
      {closingShift && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmCloseShift}
            className="bg-[#111615] border border-[#D4AF37]/40 rounded-2xl p-6 max-w-md w-full space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-base">
                Close Shift #{closingShift.id} (
                {closingShift.staff_full_name || closingShift.staff_name || `User #${closingShift.staff}`})
              </h3>
              <button
                type="button"
                onClick={() => setClosingShift(null)}
                className="p-1 rounded-lg bg-[#152822] text-[#9FB3AC] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-[#0B1F19] border border-[#D4AF37]/20 rounded-xl p-3.5 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[#9FB3AC]">Opening Float:</span>
                <span className="font-bold">₹{Number(closingShift.opening_cash || 0).toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#9FB3AC]">Cash Sales:</span>
                <span className="font-bold text-amber-300">
                  ₹{Number(closingShift.expected_cash || 0).toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#D4AF37]/15 pt-1.5">
                <span className="text-[#9FB3AC] font-bold">Expected Drawer Cash:</span>
                <span className="font-extrabold text-[#D4AF37]">
                  ₹
                  {(
                    Number(closingShift.opening_cash || 0) +
                    Number(closingShift.expected_cash || 0)
                  ).toFixed(2)}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#F7F3EB]">
                Declared Closing Cash (₹)
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={declaredCashInput}
                onChange={(e) => setDeclaredCashInput(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setClosingShift(null)}
                className="px-4 py-2 rounded-xl bg-[#152822] text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === closingShift.id}
                className="px-4 py-2 rounded-xl bg-[#D4AF37] text-[#0B1F19] text-xs font-extrabold cursor-pointer disabled:opacity-50"
              >
                {busyId === closingShift.id ? "Closing..." : "Confirm Close Shift"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}