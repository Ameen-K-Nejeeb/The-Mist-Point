import { useEffect, useMemo, useState } from "react";
import { Award, Download, RefreshCw, TrendingDown, TrendingUp } from "lucide-react";
import api from "../../api";

const PERIODS = [
  { id: "today", label: "Daily (Today)" },
  { id: "week", label: "Weekly (7 Days)" },
  { id: "month", label: "Monthly" },
  { id: "all", label: "All Time" },
];

function RevenueExpenseChart({ series = [] }) {
  const maxVal = useMemo(() => {
    const highest = Math.max(
      1,
      ...series.map((d) => Math.max(Number(d.revenue || 0), Number(d.expense || 0)))
    );
    return highest;
  }, [series]);

  if (!series.length) {
    return (
      <div className="h-52 flex items-center justify-center text-xs text-[#9FB3AC]">
        No chart data available for this period.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-[11px] text-[#9FB3AC]">
        <span>Peak: ₹{maxVal.toFixed(0)}</span>
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-emerald-300 font-semibold">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400 inline-block" />
            Revenue
          </span>
          <span className="inline-flex items-center gap-1.5 text-red-300 font-semibold">
            <span className="w-2.5 h-2.5 rounded-sm bg-red-400 inline-block" />
            Expenses
          </span>
        </div>
      </div>

      <div className="w-full overflow-x-auto pb-1">
        <div className="min-w-[460px] h-52 flex items-end gap-2.5 pt-4 px-1 border-b border-[#D4AF37]/20">
          {series.map((pt) => {
            const rev = Number(pt.revenue || 0);
            const exp = Number(pt.expense || 0);
            const revPct = Math.max(2, Math.round((rev / maxVal) * 100));
            const expPct = Math.max(2, Math.round((exp / maxVal) * 100));

            return (
              <div
                key={pt.label}
                className="flex-1 h-full flex flex-col justify-end items-center group"
                title={`${pt.label} — Revenue: ₹${rev.toFixed(0)}, Expense: ₹${exp.toFixed(0)}`}
              >
                <div className="w-full h-36 flex items-end justify-center gap-1">
                  <div
                    style={{ height: `${revPct}%` }}
                    className="w-3 sm:w-4 rounded-t bg-emerald-400/90 group-hover:bg-emerald-300 transition-all"
                  />
                  <div
                    style={{ height: `${expPct}%` }}
                    className="w-3 sm:w-4 rounded-t bg-red-400/80 group-hover:bg-red-300 transition-all"
                  />
                </div>
                <span className="mt-2 text-[10px] text-[#9FB3AC] font-semibold truncate max-w-full">
                  {pt.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default function ProfitLossPage({ onExportCsv }) {
  const [period, setPeriod] = useState("today");
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchPnl = async (selectedPeriod) => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get(`/expenses/profit_loss_summary/?period=${selectedPeriod}`);
      setSummary(res.data);
    } catch (err) {
      setError(err?.response?.data?.detail || "Could not load Profit & Loss data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPnl(period);
  }, [period]);

  const cashRev = Number(summary?.cash_revenue ?? 0);
  const onlineRev = Number(summary?.online_revenue ?? 0);
  const grossRev = Number(summary?.gross_revenue ?? 0);
  const totalExpenses = Number(summary?.total_expenses ?? 0);
  const netProfit = Number(summary?.net_profit ?? 0);
  const isProfit = netProfit >= 0;

  const cashPct =
    summary?.cash_percent !== undefined
      ? Number(summary.cash_percent)
      : grossRev > 0
      ? Number(((cashRev / grossRev) * 100).toFixed(1))
      : 0;

  const onlinePct =
    summary?.online_percent !== undefined
      ? Number(summary.online_percent)
      : grossRev > 0
      ? Number(((onlineRev / gross_rev) * 100).toFixed(1))
      : 0;

  const topItems = summary?.top_items || [];
  const maxItemQty = Math.max(1, ...topItems.map((i) => Number(i.qty_sold || 0)));

  return (
    <div className="w-full space-y-6">
      {/* Header + Daily / Weekly / Monthly Switcher */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold">Profit &amp; Loss Overview</h2>
          <p className="text-xs text-[#9FB3AC]">
            Real-time revenue, expenses, net profit, margin percentage, and top-selling items.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap bg-[#111615] border border-[#D4AF37]/30 rounded-xl p-1 gap-1">
            {PERIODS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriod(p.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
                  period === p.id
                    ? "bg-[#D4AF37] text-[#0B1F19]"
                    : "text-[#F7F3EB] hover:bg-[#152822]"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => fetchPnl(period)}
            className="p-2 rounded-xl bg-[#152822] border border-[#D4AF37]/30 text-[#D4AF37] hover:bg-[#1e3830] cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>

          {onExportCsv && (
            <button
              type="button"
              onClick={onExportCsv}
              className="px-3.5 py-2 rounded-xl bg-[#152822] border border-[#D4AF37]/30 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#D4AF37]" />
              Export CSV
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-red-950/70 border border-red-500/40 text-xs text-red-200">
          {error}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-4">
          <div className="text-xs text-[#9FB3AC]">Cash Sales</div>
          <div className="text-2xl font-extrabold text-amber-300 mt-1">₹{cashRev.toFixed(2)}</div>
          <div className="text-[11px] text-[#9FB3AC] mt-1">{cashPct}% of revenue</div>
        </div>

        <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-4">
          <div className="text-xs text-[#9FB3AC]">Online / UPI Sales</div>
          <div className="text-2xl font-extrabold text-emerald-300 mt-1">
            ₹{onlineRev.toFixed(2)}
          </div>
          <div className="text-[11px] text-[#9FB3AC] mt-1">{onlinePct}% of revenue</div>
        </div>

        <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-4">
          <div className="text-xs text-[#9FB3AC]">Gross Revenue</div>
          <div className="text-2xl font-extrabold mt-1">₹{grossRev.toFixed(2)}</div>
          <div className="text-[11px] text-[#9FB3AC] mt-1">
            {summary?.order_count ?? 0} completed bill(s)
          </div>
        </div>

        <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-4">
          <div className="text-xs text-[#9FB3AC]">Shop Expenses</div>
          <div className="text-2xl font-extrabold text-red-300 mt-1">
            ₹{totalExpenses.toFixed(2)}
          </div>
          <div className="text-[11px] text-[#9FB3AC] mt-1">
            {summary?.expense_count ?? 0} expense entry(s)
          </div>
        </div>

        <div
          className={`bg-[#111615] rounded-2xl p-4 border ${
            isProfit ? "border-[#D4AF37]/60" : "border-red-500/60"
          }`}
        >
          <div className="flex items-center justify-between text-xs text-[#9FB3AC]">
            <span>Net Profit &amp; Margin</span>
            {isProfit ? (
              <TrendingUp className="w-4 h-4 text-emerald-400" />
            ) : (
              <TrendingDown className="w-4 h-4 text-red-400" />
            )}
          </div>
          <div
            className={`text-2xl font-extrabold mt-1 ${
              isProfit ? "text-[#D4AF37]" : "text-red-400"
            }`}
          >
            ₹{netProfit.toFixed(2)}
          </div>
          <div
            className={`text-xs font-bold mt-1 ${
              isProfit ? "text-emerald-300" : "text-red-300"
            }`}
          >
            {summary?.margin_percent ?? 0}% Net Margin
          </div>
        </div>
      </div>

      {/* Period Graph + Payment Split / Expense Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-3">
          <h3 className="font-extrabold text-sm">
            {PERIODS.find((p) => p.id === period)?.label} Revenue vs. Expenses Graph
          </h3>
          <RevenueExpenseChart series={summary?.series || []} />
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className="w-full bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-3">
            <h3 className="font-extrabold text-sm">Payment Mode Split</h3>
            <div className="w-full h-3 rounded-full bg-[#0B1F19] overflow-hidden flex border border-[#D4AF37]/20">
              <div
                style={{ width: `${cashPct}%` }}
                className="bg-amber-400 h-full transition-all"
                title={`Cash: ${cashPct}%`}
              />
              <div
                style={{ width: `${onlinePct}%` }}
                className="bg-emerald-400 h-full transition-all"
                title={`Online/UPI: ${onlinePct}%`}
              />
            </div>
            <div className="flex flex-wrap justify-between gap-2 text-xs">
              <span className="text-amber-300 font-bold">
                Cash: {cashPct}% (₹{cashRev.toFixed(0)})
              </span>
              <span className="text-emerald-300 font-bold">
                UPI: {onlinePct}% (₹{onlineRev.toFixed(0)})
              </span>
            </div>
          </div>

          <div className="w-full bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-3">
            <h3 className="font-extrabold text-sm">Expense Breakdown by Category</h3>
            {(summary?.expense_breakdown || []).length === 0 ? (
              <div className="text-xs text-[#9FB3AC] py-3">
                No expenses recorded for this period.
              </div>
            ) : (
              <div className="space-y-2.5">
                {summary.expense_breakdown.map((row) => {
                  const share =
                    totalExpenses > 0 ? Math.round((row.total / totalExpenses) * 100) : 0;
                  return (
                    <div key={row.category} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-bold text-[#D4AF37]">
                          {row.category}{" "}
                          <span className="text-[#9FB3AC] font-normal">({row.count})</span>
                        </span>
                        <span className="font-bold text-red-300">
                          ₹{Number(row.total).toFixed(2)} ({share}%)
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-[#0B1F19] overflow-hidden">
                        <div
                          style={{ width: `${share}%` }}
                          className="h-full bg-red-400/80 rounded-full"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Section: Customer's Most Liked Food & Drinks for Selected Period */}
      <div className="w-full bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-[#D4AF37]" />
            <h3 className="font-extrabold text-sm">
              Customer&apos;s Most Liked Food &amp; Drinks (
              {PERIODS.find((p) => p.id === period)?.label})
            </h3>
          </div>
          <span className="text-[11px] text-[#9FB3AC]">Ranked by units sold</span>
        </div>

        {topItems.length === 0 ? (
          <div className="text-xs text-[#9FB3AC] py-4">
            No completed food or drink orders in this period yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {topItems.map((item, idx) => {
              const barPct = Math.max(8, Math.round((item.qty_sold / maxItemQty) * 100));
              return (
                <div
                  key={item.id}
                  className="bg-[#0B1F19] border border-[#D4AF37]/20 rounded-xl p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-extrabold text-[#D4AF37]">#{idx + 1}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded bg-[#152822] text-[#9FB3AC] font-bold">
                          {item.category}
                        </span>
                      </div>
                      <div className="font-bold text-sm mt-1">{item.name}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs font-extrabold text-emerald-300">
                        {item.qty_sold} sold
                      </div>
                      <div className="text-[11px] text-[#D4AF37] font-semibold">
                        ₹{Number(item.revenue || 0).toFixed(0)}
                      </div>
                    </div>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#111615] overflow-hidden">
                    <div
                      style={{ width: `${barPct}%` }}
                      className="h-full bg-[#D4AF37] rounded-full transition-all"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}




