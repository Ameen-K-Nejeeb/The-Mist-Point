import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Bluetooth,
  Calculator,
  CheckCircle2,
  ClipboardList,
  Download,
  FileSpreadsheet,
  Flame,
  Layers,
  LogOut,
  PieChart,
  Plus,
  Printer,
  Receipt,
  Search,
  ShieldAlert,
  Store,
  Trash2,
  Users,
  Wallet,
  XCircle,
} from "lucide-react";
import api from "./api";
import { DEFAULT_MENU } from "./data/seedMenu";
import { connectBle58mmPrinter, writeEscPosText } from "./utils/thermalPrinter";
import RightCalculator from "./components/RightCalculator.jsx";
import ReceiptModal from "./components/ReceiptModal.jsx";

const INITIAL_ORDERS = [
  {
    id: 1048,
    bill_number: "PJB-1048",
    time: "14:18",
    staff: "Arun K.",
    payment_mode: "ONLINE",
    status: "COMPLETED",
    total_amount: 450,
    cash_tendered: 450,
    summary: "Avocado Shake, 2x Carrot Loaf, Pineapple",
    items: [
      { name: "Avocado Honey Shake", quantity: 1, unit_price: 140 },
      { name: "Carrot Walnut Loaf", quantity: 2, unit_price: 110 },
      { name: "Pineapple Ginger Cooler", quantity: 1, unit_price: 90 },
    ],
  },
  {
    id: 1047,
    bill_number: "PJB-1047",
    time: "14:09",
    staff: "Arun K.",
    payment_mode: "CASH",
    status: "COMPLETED",
    total_amount: 310,
    cash_tendered: 500,
    summary: "2x Passionfruit Cooler, Homemade Plum Cake",
    items: [
      { name: "Passionfruit Mint Cooler", quantity: 2, unit_price: 95 },
      { name: "Homemade Plum Cake", quantity: 1, unit_price: 120 },
    ],
  },
  {
    id: 1046,
    bill_number: "PJB-1046",
    time: "13:52",
    staff: "Meera S.",
    payment_mode: "ONLINE",
    status: "COMPLETED",
    total_amount: 315,
    cash_tendered: 315,
    summary: "Morning Bake Combo, Chikoo Caramel Shake",
    items: [
      { name: "Morning Bake Combo", quantity: 1, unit_price: 175 },
      { name: "Chikoo Caramel Shake", quantity: 1, unit_price: 140 },
    ],
  },
];

const INITIAL_EXPENSES = [
  { id: 1, date: "02 Dec 07:15", category: "MILK", categoryLabel: "Daily Milk", title: "Milma Dairy — 24L Full Cream", payment_mode: "CASH", amount: 1344 },
  { id: 2, date: "02 Dec 08:30", category: "PULP", categoryLabel: "Fruit Pulp", title: "Idukki Fresh — 10kg Passionfruit & Chikoo", payment_mode: "ONLINE", amount: 2850 },
  { id: 3, date: "01 Dec 17:40", category: "BAKERY", categoryLabel: "Bakery Ingredients", title: "Kottayam Bakers — Butter, Walnuts & Spices", payment_mode: "ONLINE", amount: 3200 },
  { id: 4, date: "01 Dec 11:10", category: "SUGAR", categoryLabel: "Sugar & Lemons", title: "Peermade Provision — 15kg Sugar, 4kg Lemons", payment_mode: "CASH", amount: 1120 },
  { id: 5, date: "01 Dec 09:00", category: "PACKAGING", categoryLabel: "Cups & Packaging", title: "EcoPack Kerala — 500 Paper Cups & Cake Boxes", payment_mode: "ONLINE", amount: 1680 },
];

const INITIAL_VOIDS = [
  {
    id: 1,
    order_ref: "#PJB-1042",
    item_label: "Avocado Honey Shake (₹140)",
    staff: "Arun K.",
    time: "13:42",
    incident_type: "Counter Spillage / Breakage",
    reason: "Glass slipped during counter handoff; fresh replacement prepared for customer.",
    amount: 140,
    status: "PENDING",
  },
  {
    id: 2,
    order_ref: "#PJB-1035",
    item_label: "Watermelon Basil Press (₹80)",
    staff: "Meera S.",
    time: "12:15",
    incident_type: "Order Cancelled Before Prep",
    reason: "Customer switched to Chikoo Caramel Shake before juicing started.",
    amount: 80,
    status: "PENDING",
  },
];

const INITIAL_AUDIT_LOGS = [
  { id: 1, timestamp: "02 Dec 14:18", actor: "Arun K. (Staff)", event: "Order Settled", detail: "#PJB-1048 settled via ONLINE (₹450)" },
  { id: 2, timestamp: "02 Dec 13:42", actor: "Arun K. (Staff)", event: "Void Flagged", detail: "Spillage request submitted for #PJB-1042" },
  { id: 3, timestamp: "02 Dec 08:02", actor: "Owner (Admin)", event: "Batch Updated", detail: "Logged 45 Homemade Plum Cakes for morning service" },
];

export default function App() {
  // Auth & Role State
  const [signedIn, setSignedIn] = useState(false);
  const [selectedRole, setSelectedRole] = useState("STAFF"); // "STAFF" | "ADMIN"
  const [staffId, setStaffId] = useState("arun.counter01");
  const [pin, setPin] = useState("1234");
  const [loginMessage, setLoginMessage] = useState("");
  const [backendConnected, setBackendConnected] = useState(false);

  // Navigation & UI State
  const [staffTab, setStaffTab] = useState("pos"); // pos | kot | shift | settings
  const [adminTab, setAdminTab] = useState("pnl"); // pnl | expenses | menu | ledger | voids
  const [calcOpen, setCalcOpen] = useState(false);
  const [receiptModal, setReceiptModal] = useState({ order: null, type: "BILL" });
  const [blePrinter, setBlePrinter] = useState(null);
  const [printerStatus, setPrinterStatus] = useState("Virtual 58mm Ready");

  // POS State
  const [menuItems, setMenuItems] = useState(DEFAULT_MENU);
  const [activeCategory, setActiveCategory] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [ticketNumber, setTicketNumber] = useState(1049);
  const [cart, setCart] = useState([
    { menu_item_id: 1, name: "Passionfruit Mint Cooler", unit_price: 95, quantity: 2 },
    { menu_item_id: 12, name: "Homemade Plum Cake", unit_price: 120, quantity: 1 },
    { menu_item_id: 7, name: "Chikoo Caramel Shake", unit_price: 130, quantity: 1 },
  ]);
  const [kitchenNote, setKitchenNote] = useState("Less ice in Passionfruit, warm the Plum Cake");
  const [cashTendered, setCashTendered] = useState("500");

  // Ledger, Shift & Void State
  const [orders, setOrders] = useState(INITIAL_ORDERS);
  const [ledgerFilter, setLedgerFilter] = useState("ALL"); // ALL | ONLINE | CASH
  const [ledgerSearch, setLedgerSearch] = useState("");
  const [openingFloat, setOpeningFloat] = useState("2000");
  const [blindClosingCash, setBlindClosingCash] = useState("");
  const [shiftSubmittedMsg, setShiftSubmittedMsg] = useState("");

  const [voids, setVoids] = useState(INITIAL_VOIDS);
  const [voidForm, setVoidForm] = useState({
    order_ref: "#PJB-1048",
    incident_type: "Counter Spillage / Breakage",
    reason: "",
  });
  const [auditLogs, setAuditLogs] = useState(INITIAL_AUDIT_LOGS);

  // Admin Expenses & Menu/Batch State
  const [expenses, setExpenses] = useState(INITIAL_EXPENSES);
  const [expenseForm, setExpenseForm] = useState({
    category: "MILK",
    title: "",
    payment_mode: "CASH",
    amount: "",
  });

  const [newMenuForm, setNewMenuForm] = useState({
    name: "",
    category: "BAKERY",
    subtitle: "Bake Batch • Fresh",
    price: "",
    est_unit_cost: "",
    track_batch_stock: true,
    current_stock: "45",
  });

  // Try syncing live data from Django backend if available
  const syncBackendData = async () => {
    try {
      const [menuRes, ordersRes] = await Promise.all([api.get("/menu/"), api.get("/orders/")]);
      setBackendConnected(true);
      if (Array.isArray(menuRes.data) && menuRes.data.length > 0) {
        setMenuItems(
          menuRes.data.map((m) => ({
            ...m,
            price: Number(m.price),
            est_unit_cost: Number(m.est_unit_cost || 0),
            subtitle: m.track_batch_stock ? `Bake Batch • ${m.current_stock} left` : m.category,
            batch_total: m.track_batch_stock ? Math.max(m.current_stock, 45) : 0,
          }))
        );
      }
      if (Array.isArray(ordersRes.data) && ordersRes.data.length > 0) {
        setOrders(
          ordersRes.data.map((o) => ({
            id: o.id,
            bill_number: o.bill_number,
            time: new Date(o.created_at || Date.now()).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            }),
            staff: o.cashier_name || "Counter Staff",
            payment_mode: o.payment_mode,
            status: o.status,
            total_amount: Number(o.total_amount),
            cash_tendered: Number(o.cash_tendered || o.total_amount),
            summary: (o.items || []).map((i) => `${i.quantity}x ${i.name}`).join(", "),
            items: o.items || [],
          }))
        );
      }
    } catch {
      setBackendConnected(false);
    }
  };

  useEffect(() => {
    if (signedIn) {
      syncBackendData();
    }
  }, [signedIn]);

  const handleSignIn = async (e) => {
    e.preventDefault();
    setLoginMessage("");
    if (backendConnected) {
      try {
        const res = await api.post("/token/", { username: staffId, password: pin });
        localStorage.setItem("pjb_access_token", res.data.access);
      } catch {
        // Fallback into local counter session smoothly
      }
    }
    setSignedIn(true);
    setAuditLogs((prev) => [
      {
        id: Date.now(),
        timestamp: "Just now",
        actor: `${staffId} (${selectedRole})`,
        event: "Session Started",
        detail: `Signed in to ${selectedRole === "ADMIN" ? "Owner Financial Suite" : "Counter Terminal #01"}`,
      },
      ...prev,
    ]);
  };

  const handleRoleSwitch = (role) => {
    setSelectedRole(role);
    setStaffId(role === "ADMIN" ? "owner.admin" : "arun.counter01");
  };

  // Filtered Menu Items
  const filteredMenu = useMemo(() => {
    return menuItems.filter((item) => {
      const matchesCat = activeCategory === "ALL" || item.category === activeCategory;
      const matchesQuery =
        !searchQuery.trim() ||
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (item.subtitle || "").toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCat && matchesQuery;
    });
  }, [menuItems, activeCategory, searchQuery]);

  const categoryCounts = useMemo(() => {
    return {
      ALL: menuItems.length,
      JUICE: menuItems.filter((i) => i.category === "JUICE").length,
      SHAKE: menuItems.filter((i) => i.category === "SHAKE").length,
      BAKERY: menuItems.filter((i) => i.category === "BAKERY").length,
      COMBO: menuItems.filter((i) => i.category === "COMBO").length,
    };
  }, [menuItems]);

  const addItemToCart = (item) => {
    if (item.track_batch_stock && item.current_stock <= 0) {
      window.alert(`${item.name} batch is sold out.`);
      return;
    }
    setCart((prev) => {
      const existing = prev.find((c) => c.menu_item_id === item.id);
      if (existing) {
        return prev.map((c) =>
          c.menu_item_id === item.id ? { ...c, quantity: c.quantity + 1 } : c
        );
      }
      return [
        ...prev,
        {
          menu_item_id: item.id,
          name: item.name,
          unit_price: Number(item.price),
          quantity: 1,
        },
      ];
    });
  };

  const changeQty = (menuItemId, delta) => {
    setCart((prev) =>
      prev
        .map((c) => (c.menu_item_id === menuItemId ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0)
    );
  };

  const subtotal = cart.reduce((acc, item) => acc + item.unit_price * item.quantity, 0);
  const tenderedNum = Number(cashTendered || 0);
  const changeDue = Math.max(0, tenderedNum - subtotal);

  const settleTicket = async (mode) => {
    if (cart.length === 0) return;

    const billCode = `PJB-${ticketNumber}`;
    const newOrder = {
      id: Date.now(),
      bill_number: billCode,
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      staff: selectedRole === "ADMIN" ? "Owner (Admin)" : "Arun K.",
      payment_mode: mode,
      status: "COMPLETED",
      total_amount: subtotal,
      cash_tendered: mode === "CASH" ? Math.max(tenderedNum, subtotal) : subtotal,
      note: kitchenNote,
      summary: cart.map((c) => `${c.quantity}x ${c.name}`).join(", "),
      items: [...cart],
    };

    // Deduct batch stock locally for immediate feedback
    setMenuItems((prev) =>
      prev.map((m) => {
        const ordered = cart.find((c) => c.menu_item_id === m.id);
        if (!ordered || !m.track_batch_stock) return m;
        return { ...m, current_stock: Math.max(0, m.current_stock - ordered.quantity) };
      })
    );

    setOrders((prev) => [newOrder, ...prev]);
    setAuditLogs((prev) => [
      {
        id: Date.now(),
        timestamp: `02 Dec ${newOrder.time}`,
        actor: `${newOrder.staff} (${selectedRole})`,
        event: "Order Settled",
        detail: `#${billCode} settled via ${mode} (₹${subtotal})`,
      },
      ...prev,
    ]);

    if (backendConnected) {
      try {
        await api.post("/shifts/open_shift/", { opening_cash: openingFloat || "0" });
        await api.post("/orders/", {
          payment_mode: mode,
          cash_tendered: mode === "CASH" ? Math.max(tenderedNum, subtotal) : subtotal,
          note: kitchenNote,
          items: cart.map((c) => ({ menu_item_id: c.menu_item_id, quantity: c.quantity })),
        });
      } catch {
        // Keep local order if API is not running
      }
    }

    setTicketNumber((n) => n + 1);
    setCart([]);
    setKitchenNote("");
    setReceiptModal({ order: newOrder, type: "BILL" });
  };

  const handlePrintKot = () => {
    if (cart.length === 0) return;
    setReceiptModal({
      order: {
        bill_number: `049`,
        payment_mode: "KOT",
        note: kitchenNote,
        items: cart,
      },
      type: "KOT",
    });
  };

  const submitVoidRequest = (e) => {
    e.preventDefault();
    if (!voidForm.reason.trim()) return;
    const req = {
      id: Date.now(),
      order_ref: voidForm.order_ref,
      item_label: `Flagged Ticket ${voidForm.order_ref}`,
      staff: "Arun K.",
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      incident_type: voidForm.incident_type,
      reason: voidForm.reason.trim(),
      amount: 140,
      status: "PENDING",
    };
    setVoids((prev) => [req, ...prev]);
    setAuditLogs((prev) => [
      {
        id: Date.now(),
        timestamp: `02 Dec ${req.time}`,
        actor: "Arun K. (Staff)",
        event: "Void Flagged",
        detail: `${req.incident_type} submitted for ${req.order_ref}`,
      },
      ...prev,
    ]);
    setVoidForm({ ...voidForm, reason: "" });
    window.alert("Void / Spillage request logged for Owner Admin review.");
  };

  const decideVoid = (id, decision) => {
    setVoids((prev) => prev.map((v) => (v.id === id ? { ...v, status: decision } : v)));
    setAuditLogs((prev) => [
      {
        id: Date.now(),
        timestamp: "Just now",
        actor: "Owner (Admin)",
        event: decision === "APPROVED" ? "Void Approved" : "Void Rejected",
        detail: `Void request #${id} marked ${decision}`,
      },
      ...prev,
    ]);
  };

  const handleBlindShiftClose = (e) => {
    e.preventDefault();
    if (blindClosingCash === "") return;
    setShiftSubmittedMsg(
      `Blind closing cash (₹${Number(blindClosingCash).toLocaleString("en-IN")}) submitted for Owner audit.`
    );
    setAuditLogs((prev) => [
      {
        id: Date.now(),
        timestamp: "Just now",
        actor: "Arun K. (Staff)",
        event: "Blind Shift Close",
        detail: `Declared drawer cash ₹${Number(blindClosingCash).toLocaleString("en-IN")}`,
      },
      ...prev,
    ]);
    setBlindClosingCash("");
  };

  const handleAddExpense = (e) => {
    e.preventDefault();
    if (!expenseForm.title.trim() || !expenseForm.amount) return;
    const categoryLabels = {
      MILK: "Daily Milk",
      PULP: "Fruit Pulp",
      SUGAR: "Sugar & Lemons",
      BAKERY: "Bakery Ingredients",
      PACKAGING: "Cups & Packaging",
      OPS: "Shop Ops & Solar",
    };
    const newExp = {
      id: Date.now(),
      date: "02 Dec Now",
      category: expenseForm.category,
      categoryLabel: categoryLabels[expenseForm.category] || expenseForm.category,
      title: expenseForm.title.trim(),
      payment_mode: expenseForm.payment_mode,
      amount: Number(expenseForm.amount),
    };
    setExpenses((prev) => [newExp, ...prev]);
    setExpenseForm({ category: "MILK", title: "", payment_mode: "CASH", amount: "" });
  };

  const handleAddMenuItem = (e) => {
    e.preventDefault();
    if (!newMenuForm.name.trim() || !newMenuForm.price) return;
    const qty = newMenuForm.track_batch_stock ? Number(newMenuForm.current_stock || 0) : 0;
    const item = {
      id: Date.now(),
      name: newMenuForm.name.trim(),
      category: newMenuForm.category,
      subtitle: newMenuForm.track_batch_stock ? `Bake Batch • ${qty} baked` : newMenuForm.subtitle,
      price: Number(newMenuForm.price),
      est_unit_cost: Number(newMenuForm.est_unit_cost || 0),
      track_batch_stock: newMenuForm.track_batch_stock,
      current_stock: qty,
      batch_total: qty,
    };
    setMenuItems((prev) => [item, ...prev]);
    setNewMenuForm({
      name: "",
      category: "BAKERY",
      subtitle: "Bake Batch • Fresh",
      price: "",
      est_unit_cost: "",
      track_batch_stock: true,
      current_stock: "45",
    });
  };

  const handlePairBlePrinter = async () => {
    try {
      const connected = await connectBle58mmPrinter();
      setBlePrinter(connected);
      setPrinterStatus(`${connected.deviceName} Connected`);
    } catch (err) {
      setPrinterStatus("Virtual 58mm Ready");
      window.alert(err.message);
    }
  };

  const handleBlePrint = async (text) => {
    if (!blePrinter?.characteristic) return;
    try {
      await writeEscPosText(blePrinter.characteristic, text);
      window.alert("Sent 58mm slip to Bluetooth printer.");
    } catch (err) {
      window.alert(`Bluetooth print failed: ${err.message}`);
    }
  };

  // Financial Calculations (Base MTD + Live Orders/Expenses)
  const completedOrders = orders.filter((o) => o.status === "COMPLETED");
  const liveOnline = completedOrders
    .filter((o) => o.payment_mode === "ONLINE")
    .reduce((s, o) => s + Number(o.total_amount), 0);
  const liveCash = completedOrders
    .filter((o) => o.payment_mode === "CASH")
    .reduce((s, o) => s + Number(o.total_amount), 0);

  const grossRevenue = 38940 + (liveOnline + liveCash - 1075);
  const onlineRevenue = 23180 + (liveOnline - 765);
  const cashRevenue = 15760 + (liveCash - 310);
  const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount), 0) + 6226; // MTD baseline + logged
  const netProfit = grossRevenue - totalExpenses;
  const netMarginPct = grossRevenue > 0 ? ((netProfit / grossRevenue) * 100).toFixed(1) : "0.0";

  const exportLedgerCsv = () => {
    const header = "Bill Number,Time,Staff,Payment Mode,Status,Total (INR)\n";
    const rows = orders
      .map((o) => `${o.bill_number},${o.time},${o.staff},${o.payment_mode},${o.status},${o.total_amount}`)
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "parunthumpara-payment-ledger.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  // Sign-In Screen
  if (!signedIn) {
    return (
      <div className="min-h-screen bg-[#0B1F19] text-[#F7F3EB] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-[#111615] border border-[#D4AF37]/40 rounded-3xl p-7 shadow-2xl space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[11px] uppercase tracking-widest text-[#D4AF37] font-bold">
                Parunthumpara • Idukki, Kerala
              </div>
              <h1 className="text-xl font-extrabold mt-0.5">Parunthumpara Juice &amp; Bake</h1>
            </div>
            <span className="text-[11px] px-2.5 py-1 rounded-full bg-[#152822] text-[#D4AF37] border border-[#D4AF37]/30 font-semibold">
              58mm BT Ready
            </span>
          </div>

          <p className="text-xs text-[#9FB3AC]">
            Select your operational role to launch terminal. Counter &amp; Admin sessions sync automatically.
          </p>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleRoleSwitch("STAFF")}
              className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                selectedRole === "STAFF"
                  ? "bg-[#152822] border-[#D4AF37] text-[#F7F3EB]"
                  : "bg-[#0B1F19] border-[#D4AF37]/15 text-[#9FB3AC]"
              }`}
            >
              <div className="flex items-center gap-2 font-bold text-sm">
                <Users className="w-4 h-4 text-[#D4AF37]" />
                <span>Counter Staff (User)</span>
              </div>
              <div className="text-[11px] text-[#9FB3AC] mt-1">Billing, KOT &amp; Cash</div>
            </button>

            <button
              type="button"
              onClick={() => handleRoleSwitch("ADMIN")}
              className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                selectedRole === "ADMIN"
                  ? "bg-[#152822] border-[#D4AF37] text-[#F7F3EB]"
                  : "bg-[#0B1F19] border-[#D4AF37]/15 text-[#9FB3AC]"
              }`}
            >
              <div className="flex items-center gap-2 font-bold text-sm">
                <Store className="w-4 h-4 text-[#D4AF37]" />
                <span>Shop Owner (Admin)</span>
              </div>
              <div className="text-[11px] text-[#9FB3AC] mt-1">P&amp;L, Expenses &amp; Audits</div>
            </button>
          </div>

          <form onSubmit={handleSignIn} className="space-y-3.5">
            <div>
              <label className="block text-xs text-[#9FB3AC] mb-1">Staff / Owner ID</label>
              <input
                type="text"
                value={staffId}
                onChange={(e) => setStaffId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-sm text-[#F7F3EB] focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#9FB3AC] mb-1">4-Digit Counter PIN</label>
              <input
                type="password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-sm text-[#F7F3EB] focus:outline-none focus:border-[#D4AF37]"
              />
            </div>
            {loginMessage && <div className="text-xs text-red-300">{loginMessage}</div>}
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-[#D4AF37] text-[#0B1F19] font-extrabold text-sm hover:brightness-110 cursor-pointer"
            >
              Sign In to Counter POS
            </button>
          </form>
        </div>

        <RightCalculator isOpen={calcOpen} setIsOpen={setCalcOpen} />
      </div>
    );
  }

  const filteredLedgerOrders = orders.filter((o) => {
    const matchesMode = ledgerFilter === "ALL" || o.payment_mode === ledgerFilter;
    const matchesSearch =
      !ledgerSearch.trim() ||
      o.bill_number.toLowerCase().includes(ledgerSearch.toLowerCase()) ||
      (o.staff || "").toLowerCase().includes(ledgerSearch.toLowerCase()) ||
      (o.summary || "").toLowerCase().includes(ledgerSearch.toLowerCase());
    return matchesMode && matchesSearch;
  });

  const pendingVoidsCount = voids.filter((v) => v.status === "PENDING").length;

  return (
    <div className="min-h-screen bg-[#0B1F19] text-[#F7F3EB] flex flex-col">
      {/* Top Bar */}
      <header className="bg-[#111615] border-b border-[#D4AF37]/30 px-4 lg:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#152822] border border-[#D4AF37]/40 flex items-center justify-center text-[#D4AF37] font-extrabold">
            PJB
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-sm lg:text-base">Parunthumpara Juice &amp; Bake</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold">
                {printerStatus}
              </span>
            </div>
            <div className="text-[11px] text-[#9FB3AC]">
              {selectedRole === "STAFF"
                ? "Counter Terminal #01 • Shift #02 (Arun K.)"
                : "Owner Financial & Operations Suite • Hilltop Main Rd"}
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="flex items-center gap-1.5 flex-wrap">
          {selectedRole === "STAFF" ? (
            <>
              {[
                { id: "pos", label: "Counter POS" },
                { id: "kot", label: "KOT & Receipt" },
                { id: "shift", label: "Shift & Void" },
                { id: "settings", label: "Settings" },
              ].map((t) => (
                <button
                  type="button"
                  key={t.id}
                  onClick={() => setStaffTab(t.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
                    staffTab === t.id
                      ? "bg-[#D4AF37] text-[#0B1F19]"
                      : "bg-[#152822] text-[#F7F3EB] hover:bg-[#1e3830]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </>
          ) : (
            <>
              {[
                { id: "pnl", label: "P&L Overview" },
                { id: "expenses", label: "Expenses" },
                { id: "menu", label: "Menu & Batches" },
                { id: "ledger", label: "Payment Ledger" },
                { id: "voids", label: `Audit & Voids (${pendingVoidsCount})` },
              ].map((t) => (
                <button
                  type="button"
                  key={t.id}
                  onClick={() => setAdminTab(t.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
                    adminTab === t.id
                      ? "bg-[#D4AF37] text-[#0B1F19]"
                      : "bg-[#152822] text-[#F7F3EB] hover:bg-[#1e3830]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </>
          )}
        </nav>

        {/* Role Switcher & Logout */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleRoleSwitch(selectedRole === "STAFF" ? "ADMIN" : "STAFF")}
            className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-[#152822] text-[#D4AF37] border border-[#D4AF37]/40 hover:bg-[#1e3830] cursor-pointer"
          >
            {selectedRole === "STAFF" ? "STAFF" : "OWNER / ADMIN"} ⇄
          </button>
          <button
            type="button"
            onClick={() => setSignedIn(false)}
            className="p-1.5 rounded-lg bg-red-950/60 text-red-200 border border-red-800/40 hover:bg-red-900/60 cursor-pointer"
            title="Sign Out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto space-y-6">
        {/* ================= STAFF WORKSPACE ================= */}
        {selectedRole === "STAFF" && staffTab === "pos" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Categories Sidebar */}
            <div className="lg:col-span-2 bg-[#111615] border border-[#D4AF37]/25 rounded-2xl p-3 space-y-1.5 h-fit">
              <div className="text-[10px] uppercase tracking-widest text-[#9FB3AC] font-bold px-2 py-1">
                CATEGORIES
              </div>
              {[
                { key: "ALL", label: "All Items" },
                { key: "JUICE", label: "Juices" },
                { key: "SHAKE", label: "Milkshakes" },
                { key: "BAKERY", label: "Bakery" },
                { key: "COMBO", label: "Combos" },
              ].map((c) => (
                <button
                  type="button"
                  key={c.key}
                  onClick={() => setActiveCategory(c.key)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    activeCategory === c.key
                      ? "bg-[#D4AF37] text-[#0B1F19]"
                      : "text-[#F7F3EB] hover:bg-[#152822]"
                  }`}
                >
                  <span>{c.label}</span>
                  <span className="opacity-80">{categoryCounts[c.key] ?? 0}</span>
                </button>
              ))}
            </div>

            {/* Menu Grid */}
            <div className="lg:col-span-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#111615] border border-[#D4AF37]/25 rounded-2xl p-3">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-[#9FB3AC] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search fresh juices, shakes, or homemade bakes..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/20 text-xs text-[#F7F3EB] focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
                <span className="text-[11px] text-[#9FB3AC] px-2">Tap item to add to ticket</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {filteredMenu.map((item) => {
                  const isLow = item.track_batch_stock && item.current_stock <= 5;
                  return (
                    <button
                      type="button"
                      key={item.id}
                      onClick={() => addItemToCart(item)}
                      className="text-left bg-[#111615] hover:bg-[#152822] border border-[#D4AF37]/25 hover:border-[#D4AF37]/60 rounded-2xl p-3.5 flex flex-col justify-between transition cursor-pointer"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[10px] uppercase tracking-wider text-[#9FB3AC]">
                            {item.subtitle || item.category}
                          </span>
                          {item.track_batch_stock && (
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                                isLow
                                  ? "bg-amber-500/20 text-amber-300"
                                  : "bg-emerald-500/15 text-emerald-300"
                              }`}
                            >
                              {item.current_stock} left
                            </span>
                          )}
                        </div>
                        <div className="font-bold text-sm mt-1 text-[#F7F3EB]">{item.name}</div>
                      </div>

                      <div className="flex items-center justify-between mt-3 pt-2 border-t border-[#D4AF37]/10">
                        <span className="text-[#D4AF37] font-extrabold text-sm">₹{item.price}</span>
                        <span className="text-[11px] px-2 py-0.5 rounded-lg bg-[#152822] text-[#F7F3EB] font-semibold">
                          + Add
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Order Settlement Ticket */}
            <div className="lg:col-span-4 bg-[#111615] border border-[#D4AF37]/35 rounded-2xl p-4 flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center justify-between pb-3 border-b border-[#D4AF37]/20">
                  <div>
                    <div className="text-[10px] uppercase tracking-widest text-[#D4AF37] font-bold">
                      Live Order Settlement
                    </div>
                    <h2 className="font-extrabold text-base">Ticket #PJB-{ticketNumber}</h2>
                  </div>
                  <span className="text-[11px] px-2.5 py-1 rounded-lg bg-[#152822] text-[#9FB3AC]">
                    {cart.reduce((s, c) => s + c.quantity, 0)} Items
                  </span>
                </div>

                <div className="mt-3 space-y-2 max-h-56 overflow-y-auto pr-1">
                  {cart.length === 0 ? (
                    <div className="text-center py-8 text-xs text-[#9FB3AC]">
                      Tap a juice, shake, or bake item to start billing.
                    </div>
                  ) : (
                    cart.map((c) => (
                      <div
                        key={c.menu_item_id}
                        className="flex items-center justify-between bg-[#0B1F19] border border-[#D4AF37]/15 rounded-xl px-3 py-2 text-xs"
                      >
                        <div className="min-w-0 pr-2">
                          <div className="font-bold truncate">{c.name}</div>
                          <div className="text-[#9FB3AC]">₹{c.unit_price} each</div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => changeQty(c.menu_item_id, -1)}
                            className="w-6 h-6 rounded bg-[#152822] font-bold cursor-pointer"
                          >
                            -
                          </button>
                          <span className="w-5 text-center font-bold">{c.quantity}</span>
                          <button
                            type="button"
                            onClick={() => changeQty(c.menu_item_id, 1)}
                            className="w-6 h-6 rounded bg-[#152822] font-bold cursor-pointer"
                          >
                            +
                          </button>
                          <span className="w-12 text-right font-extrabold text-[#D4AF37]">
                            ₹{(c.unit_price * c.quantity).toFixed(0)}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="mt-3">
                  <label className="block text-[11px] text-[#9FB3AC] mb-1">
                    Customer / Kitchen Note
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., Less sugar, no ice, warm cake"
                    value={kitchenNote}
                    onChange={(e) => setKitchenNote(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/20 text-xs text-[#F7F3EB]"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-[#D4AF37]/20 space-y-3">
                <div className="flex justify-between text-xs text-[#9FB3AC]">
                  <span>Subtotal (Incl. GST)</span>
                  <span>₹{subtotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-base font-extrabold">
                  <span>Total Payable</span>
                  <span className="text-[#D4AF37]">₹{subtotal.toFixed(2)}</span>
                </div>

                {/* Cash Tender & Quick Chips */}
                <div className="bg-[#0B1F19] border border-[#D4AF37]/20 rounded-xl p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#9FB3AC]">Cash Tendered (₹)</span>
                    <input
                      type="number"
                      value={cashTendered}
                      onChange={(e) => setCashTendered(e.target.value)}
                      className="w-24 px-2 py-1 rounded bg-[#111615] border border-[#D4AF37]/30 text-right font-mono text-xs text-[#F7F3EB]"
                    />
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[50, 100, 200, 500].map((amt) => (
                      <button
                        type="button"
                        key={amt}
                        onClick={() => setCashTendered(String(amt))}
                        className="py-1 rounded bg-[#152822] hover:bg-[#1f3b32] text-[11px] font-bold text-[#D4AF37] cursor-pointer"
                      >
                        +₹{amt}
                      </button>
                    ))}
                  </div>
                  <div className="flex justify-between text-xs pt-1 border-t border-[#D4AF37]/10">
                    <span className="text-[#9FB3AC]">Change to Return</span>
                    <span className="font-bold text-emerald-300">₹{changeDue.toFixed(2)}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handlePrintKot}
                  disabled={cart.length === 0}
                  className="w-full py-2 rounded-xl bg-[#152822] hover:bg-[#1f3b32] border border-[#D4AF37]/30 text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-[#D4AF37]" />
                  Print KOT (58mm)
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={cart.length === 0}
                    onClick={() => settleTicket("ONLINE")}
                    className="py-3 rounded-xl bg-emerald-500 text-[#0B1F19] font-extrabold text-xs hover:brightness-110 disabled:opacity-40 cursor-pointer"
                  >
                    Pay Online (UPI)
                  </button>
                  <button
                    type="button"
                    disabled={cart.length === 0}
                    onClick={() => settleTicket("CASH")}
                    className="py-3 rounded-xl bg-[#D4AF37] text-[#0B1F19] font-extrabold text-xs hover:brightness-110 disabled:opacity-40 cursor-pointer"
                  >
                    Pay Cash
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STAFF: KOT & 58mm Receipt Preview */}
        {selectedRole === "STAFF" && staffTab === "kot" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-extrabold text-base">KOT &amp; 58mm Bluetooth Print Queue</h2>
                  <p className="text-xs text-[#9FB3AC]">
                    Kitchen Order Ticket and customer billing slip formatted for 58mm thermal rolls.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStaffTab("pos")}
                  className="px-3 py-1.5 rounded-lg bg-[#152822] text-xs font-bold cursor-pointer"
                >
                  Back to POS
                </button>
              </div>

              <div className="space-y-2.5">
                {orders.slice(0, 6).map((o) => (
                  <div
                    key={o.id}
                    className="flex flex-wrap items-center justify-between gap-2 bg-[#0B1F19] border border-[#D4AF37]/20 rounded-xl p-3 text-xs"
                  >
                    <div>
                      <div className="font-bold">
                        #{o.bill_number} • <span className="text-[#D4AF37]">₹{o.total_amount}</span>
                      </div>
                      <div className="text-[#9FB3AC]">{o.summary}</div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setReceiptModal({ order: o, type: "KOT" })}
                        className="px-2.5 py-1.5 rounded-lg bg-[#152822] text-xs font-bold cursor-pointer"
                      >
                        Reprint KOT
                      </button>
                      <button
                        type="button"
                        onClick={() => setReceiptModal({ order: o, type: "BILL" })}
                        className="px-2.5 py-1.5 rounded-lg bg-[#D4AF37] text-[#0B1F19] text-xs font-bold cursor-pointer"
                      >
                        Print Receipt
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 flex flex-col items-center">
              <div className="w-full flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-[#D4AF37]">58mm Bluetooth Preview</span>
                <span className="text-[11px] text-emerald-300">{printerStatus}</span>
              </div>
              <pre className="bg-[#FAF7F0] text-[#141414] font-mono text-xs p-4 rounded-xl border-y-4 border-dashed border-stone-400 w-full max-w-xs">
{`   PARUNTHUMPARA JUICE & BAKE   
     Hilltop Main Rd, Idukki     
--------------------------------
*** KOT #048 *** • 02/12 14:18
2x Passionfruit Mint Cooler
1x Homemade Plum Cake (Warm)
1x Chikoo Caramel Shake
--------------------------------
NOTE: Less ice, warm cake
      *** KITCHEN COPY ***      `}
              </pre>
            </div>
          </div>
        )}

        {/* STAFF: Shift & Void */}
        {selectedRole === "STAFF" && staffTab === "shift" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={handleBlindShiftClose}
              className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-4"
            >
              <div>
                <div className="text-[10px] uppercase tracking-widest text-[#D4AF37] font-bold">
                  Shift #02 • Arun K. • Started 08:00 AM
                </div>
                <h2 className="font-extrabold text-base mt-0.5">Blind Shift-Closing Cash Entry</h2>
                <p className="text-xs text-[#9FB3AC] mt-1">
                  Count physical cash in drawer. System totals remain hidden until Admin audit.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="bg-[#0B1F19] border border-[#D4AF37]/20 rounded-xl p-3">
                  <div className="text-[#9FB3AC]">Opening Drawer Float</div>
                  <div className="text-base font-extrabold text-[#D4AF37] mt-1">
                    ₹{Number(openingFloat || 0).toLocaleString("en-IN")}
                  </div>
                </div>
                <div className="bg-[#0B1F19] border border-[#D4AF37]/20 rounded-xl p-3">
                  <div className="text-[#9FB3AC]">Orders Billed (Shift #02)</div>
                  <div className="text-base font-extrabold mt-1">{orders.length} Tickets</div>
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#9FB3AC] mb-1">
                  Opening Float (₹)
                </label>
                <input
                  type="number"
                  value={openingFloat}
                  onChange={(e) => setOpeningFloat(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-sm text-[#F7F3EB]"
                />
              </div>

              <div>
                <label className="block text-xs text-[#9FB3AC] mb-1">
                  Declared Drawer Cash Count (₹)
                </label>
                <input
                  type="number"
                  required
                  placeholder="Enter counted physical cash in ₹"
                  value={blindClosingCash}
                  onChange={(e) => setBlindClosingCash(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-sm text-[#F7F3EB]"
                />
              </div>

              {shiftSubmittedMsg && (
                <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-200">
                  {shiftSubmittedMsg}
                </div>
              )}

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#D4AF37] text-[#0B1F19] font-extrabold text-xs hover:brightness-110 cursor-pointer"
              >
                Submit Blind Shift Close
              </button>
            </form>

            <form
              onSubmit={submitVoidRequest}
              className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-4"
            >
              <div>
                <h2 className="font-extrabold text-base">Submit Void / Spillage Request</h2>
                <p className="text-xs text-[#9FB3AC] mt-1">
                  Requires mandatory reason for Owner Admin audit.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#9FB3AC] mb-1">Order Reference</label>
                  <input
                    type="text"
                    value={voidForm.order_ref}
                    onChange={(e) => setVoidForm({ ...voidForm, order_ref: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#9FB3AC] mb-1">Incident Type</label>
                  <select
                    value={voidForm.incident_type}
                    onChange={(e) => setVoidForm({ ...voidForm, incident_type: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
                  >
                    <option value="Counter Spillage / Breakage">Counter Spillage / Breakage</option>
                    <option value="Order Cancelled Before Prep">Order Cancelled Before Prep</option>
                    <option value="Wrong Item Billed">Wrong Item Billed</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#9FB3AC] mb-1">Mandatory Explanation</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Describe what happened for Owner review..."
                  value={voidForm.reason}
                  onChange={(e) => setVoidForm({ ...voidForm, reason: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-red-500/80 hover:bg-red-500 text-white font-bold text-xs cursor-pointer"
              >
                Send Void Request to Admin
              </button>
            </form>
          </div>
        )}

        {/* STAFF: Settings / Printer */}
        {selectedRole === "STAFF" && staffTab === "settings" && (
          <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-6 max-w-xl space-y-4">
            <div className="flex items-center gap-2 text-[#D4AF37] font-extrabold">
              <Bluetooth className="w-5 h-5" />
              <span>Shop Profile &amp; 58mm Bluetooth Printer</span>
            </div>
            <p className="text-xs text-[#9FB3AC]">
              No physical printer connected? Use the built-in 32-column Virtual 58mm Preview anytime,
              or pair a 58mm BLE thermal printer when your hardware arrives.
            </p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handlePairBlePrinter}
                className="px-4 py-2.5 rounded-xl bg-[#D4AF37] text-[#0B1F19] font-bold text-xs cursor-pointer"
              >
                Pair New Printer (BLE)
              </button>
              <button
                type="button"
                onClick={() =>
                  setReceiptModal({
                    order: {
                      bill_number: "TEST-01",
                      payment_mode: "CASH",
                      total_amount: 95,
                      items: [{ name: "Passionfruit Mint Cooler", quantity: 1, unit_price: 95 }],
                    },
                    type: "BILL",
                  })
                }
                className="px-4 py-2.5 rounded-xl bg-[#152822] border border-[#D4AF37]/30 font-bold text-xs cursor-pointer"
              >
                Run 58mm Test Print
              </button>
            </div>
          </div>
        )}

        {/* ================= OWNER / ADMIN WORKSPACE ================= */}
        {selectedRole === "ADMIN" && adminTab === "pnl" && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold">Profit &amp; Loss Overview</h2>
                <p className="text-xs text-[#9FB3AC]">
                  December 2026 MTD • Real-time Online + Cash revenue netted against shop ingredient &amp; bakery expenses.
                </p>
              </div>
              <button
                type="button"
                onClick={exportLedgerCsv}
                className="px-3.5 py-2 rounded-xl bg-[#152822] border border-[#D4AF37]/30 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#D4AF37]" />
                Export CSV Report
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-4">
                <div className="text-xs text-[#9FB3AC]">Gross Revenue</div>
                <div className="text-2xl font-extrabold text-[#F7F3EB] mt-1">
                  ₹{grossRevenue.toLocaleString("en-IN")}
                </div>
                <div className="text-[11px] text-emerald-300 mt-1">+14.2% vs prior</div>
              </div>

              <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-4">
                <div className="text-xs text-[#9FB3AC]">Online / UPI Split</div>
                <div className="text-2xl font-extrabold text-emerald-300 mt-1">
                  ₹{onlineRevenue.toLocaleString("en-IN")}
                </div>
                <div className="text-[11px] text-[#9FB3AC] mt-1">UPI &amp; Card settlements</div>
              </div>

              <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-4">
                <div className="text-xs text-[#9FB3AC]">Cash Split</div>
                <div className="text-2xl font-extrabold text-amber-300 mt-1">
                  ₹{cashRevenue.toLocaleString("en-IN")}
                </div>
                <div className="text-[11px] text-[#9FB3AC] mt-1">Counter cash drawer</div>
              </div>

              <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-4">
                <div className="text-xs text-[#9FB3AC]">Total Expenses</div>
                <div className="text-2xl font-extrabold text-red-300 mt-1">
                  ₹{totalExpenses.toLocaleString("en-IN")}
                </div>
                <div className="text-[11px] text-[#9FB3AC] mt-1">Pulp, Milk, Bake, Cups</div>
              </div>

              <div className="bg-[#111615] border border-[#D4AF37]/50 rounded-2xl p-4">
                <div className="text-xs text-[#9FB3AC]">Net Profit &amp; Margin</div>
                <div className="text-2xl font-extrabold text-[#D4AF37] mt-1">
                  ₹{netProfit.toLocaleString("en-IN")}
                </div>
                <div className="text-[11px] text-emerald-300 mt-1">{netMarginPct}% Net Margin</div>
              </div>
            </div>
          </div>
        )}

        {selectedRole === "ADMIN" && adminTab === "expenses" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleAddExpense}
              className="lg:col-span-4 bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-3 h-fit"
            >
              <h2 className="font-extrabold text-base">Quick-Add Daily Expense</h2>
              <p className="text-xs text-[#9FB3AC]">
                Log daily ingredient deliveries and track monthly shop expenditure by payment mode.
              </p>

              <div>
                <label className="block text-xs text-[#9FB3AC] mb-1">Category</label>
                <select
                  value={expenseForm.category}
                  onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
                >
                  <option value="MILK">Daily Milk &amp; Dairy</option>
                  <option value="PULP">Fruit Pulp &amp; Fresh Produce</option>
                  <option value="SUGAR">Sugar &amp; Lemons</option>
                  <option value="BAKERY">Bakery Ingredients</option>
                  <option value="PACKAGING">Cups, Straws &amp; Boxes</option>
                  <option value="OPS">Gas, Solar &amp; Shop Ops</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-[#9FB3AC] mb-1">Supplier / Note</label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Milma Dairy — 24L Full Cream"
                  value={expenseForm.title}
                  onChange={(e) => setExpenseForm({ ...expenseForm, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#9FB3AC] mb-1">Payment Mode</label>
                  <select
                    value={expenseForm.payment_mode}
                    onChange={(e) => setExpenseForm({ ...expenseForm, payment_mode: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
                  >
                    <option value="CASH">Cash</option>
                    <option value="ONLINE">Online</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#9FB3AC] mb-1">Amount (₹)</label>
                  <input
                    type="number"
                    required
                    placeholder="1344"
                    value={expenseForm.amount}
                    onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#D4AF37] text-[#0B1F19] font-extrabold text-xs hover:brightness-110 cursor-pointer"
              >
                Log Expense
              </button>
            </form>

            <div className="lg:col-span-8 bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 overflow-x-auto">
              <h2 className="font-extrabold text-base mb-3">
                Expense Tracker (Pulp, Milk, Sugar &amp; Supplies)
              </h2>
              <table className="w-full text-xs text-left">
                <thead className="text-[#9FB3AC] border-b border-[#D4AF37]/20">
                  <tr>
                    <th className="py-2">Date</th>
                    <th>Category</th>
                    <th>Supplier / Note</th>
                    <th>Mode</th>
                    <th className="text-right">Amount (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D4AF37]/10">
                  {expenses.map((exp) => (
                    <tr key={exp.id}>
                      <td className="py-2.5 text-[#9FB3AC]">{exp.date}</td>
                      <td className="font-semibold text-[#D4AF37]">{exp.categoryLabel}</td>
                      <td>{exp.title}</td>
                      <td>{exp.payment_mode}</td>
                      <td className="text-right font-bold text-red-300">
                        ₹{Number(exp.amount).toLocaleString("en-IN")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {selectedRole === "ADMIN" && adminTab === "menu" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleAddMenuItem}
              className="lg:col-span-4 bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-3 h-fit"
            >
              <h2 className="font-extrabold text-base">Add Menu Item / Cake Batch</h2>
              <p className="text-xs text-[#9FB3AC]">
                Lock daily baked batch counts (e.g., 45 cakes) so stock deducts on every sale.
              </p>
              <input
                type="text"
                required
                placeholder="Item Name (e.g., Homemade Plum Cake)"
                value={newMenuForm.name}
                onChange={(e) => setNewMenuForm({ ...newMenuForm, name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={newMenuForm.category}
                  onChange={(e) => setNewMenuForm({ ...newMenuForm, category: e.target.value })}
                  className="px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
                >
                  <option value="BAKERY">Bakery</option>
                  <option value="JUICE">Juice</option>
                  <option value="SHAKE">Milkshake</option>
                  <option value="COMBO">Combo</option>
                </select>
                <input
                  type="number"
                  required
                  placeholder="Selling Price (₹)"
                  value={newMenuForm.price}
                  onChange={(e) => setNewMenuForm({ ...newMenuForm, price: e.target.value })}
                  className="px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
                />
              </div>
              <input
                type="number"
                placeholder="Est. Cost per Unit (₹)"
                value={newMenuForm.est_unit_cost}
                onChange={(e) => setNewMenuForm({ ...newMenuForm, est_unit_cost: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
              />
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={newMenuForm.track_batch_stock}
                  onChange={(e) =>
                    setNewMenuForm({ ...newMenuForm, track_batch_stock: e.target.checked })
                  }
                />
                <span>Track Baked Batch Stock</span>
              </label>
              {newMenuForm.track_batch_stock && (
                <input
                  type="number"
                  placeholder="Batch Qty (e.g., 45)"
                  value={newMenuForm.current_stock}
                  onChange={(e) => setNewMenuForm({ ...newMenuForm, current_stock: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
                />
              )}
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#D4AF37] text-[#0B1F19] font-extrabold text-xs hover:brightness-110 cursor-pointer"
              >
                Save Menu Item
              </button>
            </form>

            <div className="lg:col-span-8 bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 overflow-x-auto">
              <h2 className="font-extrabold text-base mb-3">Menu &amp; Bakery Batch Manager</h2>
              <table className="w-full text-xs text-left">
                <thead className="text-[#9FB3AC] border-b border-[#D4AF37]/20">
                  <tr>
                    <th className="py-2">Item Name</th>
                    <th>Category</th>
                    <th>Price</th>
                    <th>Est. Cost</th>
                    <th>Margin</th>
                    <th>Batch Stock</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D4AF37]/10">
                  {menuItems.map((m) => {
                    const margin =
                      m.price > 0
                        ? `${(((m.price - (m.est_unit_cost || 0)) / m.price) * 100).toFixed(1)}%`
                        : "-";
                    return (
                      <tr key={m.id}>
                        <td className="py-2.5 font-bold">{m.name}</td>
                        <td>{m.category}</td>
                        <td className="text-[#D4AF37] font-bold">₹{m.price}</td>
                        <td>₹{m.est_unit_cost || 0}</td>
                        <td className="text-emerald-300">{margin}</td>
                        <td>
                          {m.track_batch_stock
                            ? `${m.current_stock} / ${m.batch_total || m.current_stock} left`
                            : "Unlimited / Prep"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {selectedRole === "ADMIN" && adminTab === "ledger" && (
          <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-extrabold text-base">
                  Payment Ledger &amp; Cash vs. Online Reconciliation
                </h2>
                <p className="text-xs text-[#9FB3AC]">
                  Every completed order tagged by settlement mode alongside drawer cash reconciliation.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {["ALL", "ONLINE", "CASH"].map((mode) => (
                  <button
                    type="button"
                    key={mode}
                    onClick={() => setLedgerFilter(mode)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      ledgerFilter === mode
                        ? "bg-[#D4AF37] text-[#0B1F19]"
                        : "bg-[#152822] text-[#F7F3EB]"
                    }`}
                  >
                    {mode === "ALL" ? "All Modes" : mode}
                  </button>
                ))}
                <input
                  type="text"
                  placeholder="Filter by Bill # or Staff..."
                  value={ledgerSearch}
                  onChange={(e) => setLedgerSearch(e.target.value)}
                  className="px-3 py-1.5 rounded-lg bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-[#9FB3AC] border-b border-[#D4AF37]/20">
                  <tr>
                    <th className="py-2">Order #</th>
                    <th>Time</th>
                    <th>Summary</th>
                    <th>Staff</th>
                    <th>Payment Mode</th>
                    <th className="text-right">Total (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D4AF37]/10">
                  {filteredLedgerOrders.map((o) => (
                    <tr key={o.id}>
                      <td className="py-2.5 font-mono font-bold">#{o.bill_number}</td>
                      <td className="text-[#9FB3AC]">{o.time}</td>
                      <td>{o.summary}</td>
                      <td>{o.staff}</td>
                      <td>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            o.payment_mode === "ONLINE"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-amber-500/20 text-amber-300"
                          }`}
                        >
                          {o.payment_mode}
                        </span>
                      </td>
                      <td className="text-right font-extrabold text-[#D4AF37]">₹{o.total_amount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {selectedRole === "ADMIN" && adminTab === "voids" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-3">
              <h2 className="font-extrabold text-base">Pending Void / Spillage Approvals</h2>
              <p className="text-xs text-[#9FB3AC]">
                Review flagged staff void/spillage requests and inspect chronological system accountability logs.
              </p>

              {voids.map((v) => (
                <div
                  key={v.id}
                  className="bg-[#0B1F19] border border-[#D4AF37]/20 rounded-xl p-3.5 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#D4AF37]">
                      {v.order_ref} • {v.incident_type}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        v.status === "PENDING"
                          ? "bg-amber-500/20 text-amber-300"
                          : v.status === "APPROVED"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-red-500/20 text-red-300"
                      }`}
                    >
                      {v.status}
                    </span>
                  </div>
                  <div className="text-[#F7F3EB]">{v.reason}</div>
                  <div className="text-[11px] text-[#9FB3AC]">
                    By {v.staff} at {v.time} • ₹{v.amount}
                  </div>
                  {v.status === "PENDING" && (
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => decideVoid(v.id, "APPROVED")}
                        className="px-3 py-1 rounded-lg bg-emerald-500 text-[#0B1F19] font-bold cursor-pointer"
                      >
                        Approve Void
                      </button>
                      <button
                        type="button"
                        onClick={() => decideVoid(v.id, "REJECTED")}
                        className="px-3 py-1 rounded-lg bg-red-900/80 text-red-200 font-bold cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-3">
              <h2 className="font-extrabold text-base">Chronological Audit Trail</h2>
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="bg-[#0B1F19] border border-[#D4AF37]/15 rounded-xl p-3 text-xs"
                  >
                    <div className="flex items-center justify-between text-[11px] text-[#9FB3AC]">
                      <span>{log.timestamp}</span>
                      <span className="text-[#D4AF37] font-semibold">{log.actor}</span>
                    </div>
                    <div className="font-bold mt-1">{log.event}</div>
                    <div className="text-[#9FB3AC]">{log.detail}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Right-Edge Collapsible Calculator */}
      <RightCalculator isOpen={calcOpen} setIsOpen={setCalcOpen} />

      {/* 58mm Receipt / KOT Modal */}
      <ReceiptModal
        order={receiptModal.order}
        type={receiptModal.type}
        blePrinter={blePrinter}
        onBlePrint={handleBlePrint}
        onClose={() => setReceiptModal({ order: null, type: "BILL" })}
      />
    </div>
  );
}