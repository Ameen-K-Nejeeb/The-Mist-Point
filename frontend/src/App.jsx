import { useEffect, useMemo, useState } from "react";
import {
  Bluetooth,
  Download,
  Edit3,
  ImagePlus,
  KeyRound,
  LogOut,
  Printer,
  Search,
  Shield,
  Tag,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import api from "./api";
import { DEFAULT_MENU } from "./data/seedMenu";
import { connectBle58mmPrinter, writeEscPosText } from "./utils/thermalPrinter";
import RightCalculator from "./components/RightCalculator.jsx";
import ReceiptModal from "./components/ReceiptModal.jsx";

const BACKEND_ORIGIN = "http://127.0.0.1:8000";
const BASE_CATEGORIES = ["BAKERY", "JUICE", "SHAKE", "COMBO"];

function resolveMenuImage(item) {
  const raw = item?.image_url || item?.image;
  if (!raw) return null;
  if (raw.startsWith("http://") || raw.startsWith("https://") || raw.startsWith("blob:")) {
    return raw;
  }
  return `${BACKEND_ORIGIN}${raw.startsWith("/") ? "" : "/"}${raw}`;
}

export default function App() {
  // Authentication & Strict Role State ("ADMIN" or "USER")
  const [credentials, setCredentials] = useState({ username: "", password: "" });
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);

  // Navigation & UI State
  const [staffTab, setStaffTab] = useState("pos");
  const [adminTab, setAdminTab] = useState("pnl");
  const [calcOpen, setCalcOpen] = useState(false);
  const [receiptModal, setReceiptModal] = useState({ order: null, type: "BILL" });
  const [blePrinter, setBlePrinter] = useState(null);
  const [printerStatus, setPrinterStatus] = useState("Virtual 58mm Ready");

  // POS State
  const [menuItems, setMenuItems] = useState(DEFAULT_MENU);
  const [activeCategory, setActiveCategory] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [ticketNumber, setTicketNumber] = useState(1049);
  const [cart, setCart] = useState([]);
  const [kitchenNote, setKitchenNote] = useState("");
  const [cashTendered, setCashTendered] = useState("500");

  // Admin Menu & Batch Stock Category Filter + Rename + Delete State
  const [adminMenuCategory, setAdminMenuCategory] = useState("ALL");
  const [renamingCategory, setRenamingCategory] = useState(null); // { oldName, newName }
  const [renamingLoading, setRenamingLoading] = useState(false);
  const [deletingCategory, setDeletingCategory] = useState(null); // { name, count, mode, reassignTo }
  const [deletingCategoryLoading, setDeletingCategoryLoading] = useState(false);

  // Ledger, Shift & Void State
  const [orders, setOrders] = useState([]);
  const [ledgerFilter, setLedgerFilter] = useState("ALL");
  const [ledgerSearch, setLedgerSearch] = useState("");
  const [editingOrder, setEditingOrder] = useState(null);
  const [ledgerFeedback, setLedgerFeedback] = useState({ type: "", text: "" });

  const [openingFloat, setOpeningFloat] = useState("2000");
  const [blindClosingCash, setBlindClosingCash] = useState("");
  const [shiftSubmittedMsg, setShiftSubmittedMsg] = useState("");

  const [voids, setVoids] = useState([]);
  const [voidForm, setVoidForm] = useState({
    order_ref: "",
    incident_type: "Counter Spillage / Breakage",
    reason: "",
  });
  const [editingVoid, setEditingVoid] = useState(null);
  const [voidFeedback, setVoidFeedback] = useState({ type: "", text: "" });

  // Admin Expenses, Menu & Account Management State
  const [expenses, setExpenses] = useState([]);
  const [pnlSummary, setPnlSummary] = useState(null);
  const [expenseForm, setExpenseForm] = useState({
    category: "MILK",
    title: "",
    payment_mode: "CASH",
    amount: "",
    notes: "",
  });
  const [editingExpense, setEditingExpense] = useState(null);
  const [expenseFeedback, setExpenseFeedback] = useState({ type: "", text: "" });

  const [newMenuForm, setNewMenuForm] = useState({
    name: "",
    category: "BAKERY",
    customCategory: "",
    price: "",
    est_unit_cost: "0",
    track_batch_stock: true,
    current_stock: "45",
  });
  const [menuImageFile, setMenuImageFile] = useState(null);
  const [menuImagePreview, setMenuImagePreview] = useState("");
  const [savingMenu, setSavingMenu] = useState(false);
  const [menuFeedback, setMenuFeedback] = useState({ type: "", text: "" });

  const [editingMenu, setEditingMenu] = useState(null);
  const [editMenuImageFile, setEditMenuImageFile] = useState(null);
  const [editMenuImagePreview, setEditMenuImagePreview] = useState("");
  const [updatingMenu, setUpdatingMenu] = useState(false);

  // Accounts (both USER staff and ADMIN accounts)
  const [accounts, setAccounts] = useState([]);
  const [newAccountForm, setNewAccountForm] = useState({
    role: "USER",
    username: "",
    full_name: "",
    counter_pin: "",
    password: "",
  });
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [accountFeedback, setAccountFeedback] = useState({ type: "", text: "" });
  const [editingAccount, setEditingAccount] = useState(null);

  const loadAuthenticatedSession = async () => {
    const meRes = await api.get("/me/");
    const userObj = meRes.data;
    setCurrentUser(userObj);

    const [menuRes, ordersRes, voidsRes] = await Promise.all([
      api.get("/menu/"),
      api.get("/orders/"),
      api.get("/voids/"),
    ]);

    if (Array.isArray(menuRes.data)) {
      setMenuItems(
        menuRes.data.map((m) => ({
          ...m,
          category: (m.category || "BAKERY").toUpperCase(),
          price: Number(m.price),
          est_unit_cost: Number(m.est_unit_cost || 0),
          imageUrl: resolveMenuImage(m),
          subtitle: m.track_batch_stock ? `Bake Batch • ${m.current_stock} left` : m.category,
          batch_total: m.track_batch_stock ? Math.max(m.current_stock, 45) : 0,
        }))
      );
    }

    if (Array.isArray(ordersRes.data)) {
      setOrders(
        ordersRes.data.map((o) => ({
          id: o.id,
          bill_number: o.bill_number,
          time: new Date(o.created_at || Date.now()).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
          staff: o.cashier_name || "Staff",
          payment_mode: o.payment_mode,
          status: o.status,
          total_amount: Number(o.total_amount),
          cash_tendered: Number(o.cash_tendered || o.total_amount),
          note: o.note || "",
          summary: (o.items || []).map((i) => `${i.quantity}x ${i.name}`).join(", "),
          items: o.items || [],
        }))
      );
    }

    if (Array.isArray(voidsRes.data)) {
      setVoids(voidsRes.data);
    }

    if (userObj.role === "ADMIN") {
      const [expRes, pnlRes, staffRes] = await Promise.all([
        api.get("/expenses/"),
        api.get("/expenses/profit_loss_summary/"),
        api.get("/staff/"),
      ]);
      setExpenses(expRes.data || []);
      setPnlSummary(pnlRes.data || null);
      setAccounts(staffRes.data || []);
    }
  };

  useEffect(() => {
    const onExpired = () => {
      setCurrentUser(null);
      setAuthError("Session expired. Please sign in again.");
    };
    window.addEventListener("pjb:auth-expired", onExpired);

    if (localStorage.getItem("pjb_access_token")) {
      loadAuthenticatedSession().catch(() => {
        localStorage.removeItem("pjb_access_token");
        localStorage.removeItem("pjb_refresh_token");
        setCurrentUser(null);
      });
    }

    return () => window.removeEventListener("pjb:auth-expired", onExpired);
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthError("");
    if (!credentials.username.trim() || !credentials.password) {
      setAuthError("Username and password/PIN are required.");
      return;
    }
    setAuthLoading(true);
    try {
      const tokenRes = await api.post("/token/", {
        username: credentials.username.trim(),
        password: credentials.password,
      });
      localStorage.setItem("pjb_access_token", tokenRes.data.access);
      if (tokenRes.data.refresh) {
        localStorage.setItem("pjb_refresh_token", tokenRes.data.refresh);
      }
      setCredentials({ username: "", password: "" });
      await loadAuthenticatedSession();
    } catch (err) {
      localStorage.removeItem("pjb_access_token");
      localStorage.removeItem("pjb_refresh_token");
      setCurrentUser(null);
      setAuthError(
        err?.response?.data?.detail || "Invalid credentials or backend server unreachable."
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("pjb_access_token");
    localStorage.removeItem("pjb_refresh_token");
    setCurrentUser(null);
    setCart([]);
    setStaffTab("pos");
    setAdminTab("pnl");
  };

  const formatApiError = (err, fallback) => {
    const data = err?.response?.data;
    if (!data) return fallback;
    if (typeof data === "string") return data;
    if (data.detail) return data.detail;
    if (data.error) return data.error;
    const firstKey = Object.keys(data)[0];
    if (firstKey && Array.isArray(data[firstKey])) {
      return `${firstKey}: ${data[firstKey][0]}`;
    }
    return fallback;
  };

  // ================= ADMIN-ONLY CRUD: EXPENSES =================
  const handleAddExpense = async (e) => {
    e.preventDefault();
    if (currentUser?.role !== "ADMIN") return;
    if (!expenseForm.title.trim() || !expenseForm.amount) return;
    setExpenseFeedback({ type: "", text: "" });
    try {
      await api.post("/expenses/", {
        category: expenseForm.category,
        title: expenseForm.title.trim(),
        payment_mode: expenseForm.payment_mode,
        amount: Number(expenseForm.amount),
        notes: expenseForm.notes.trim(),
      });
      setExpenseForm({ category: "MILK", title: "", payment_mode: "CASH", amount: "", notes: "" });
      setExpenseFeedback({ type: "success", text: "Expense recorded." });
      await loadAuthenticatedSession();
    } catch (err) {
      setExpenseFeedback({ type: "error", text: formatApiError(err, "Could not save expense.") });
    }
  };

  const handleUpdateExpense = async (e) => {
    e.preventDefault();
    if (currentUser?.role !== "ADMIN" || !editingExpense) return;
    setExpenseFeedback({ type: "", text: "" });
    try {
      await api.patch(`/expenses/${editingExpense.id}/`, {
        category: editingExpense.category,
        title: editingExpense.title.trim(),
        payment_mode: editingExpense.payment_mode,
        amount: Number(editingExpense.amount),
        notes: (editingExpense.notes || "").trim(),
      });
      setEditingExpense(null);
      setExpenseFeedback({ type: "success", text: "Expense updated." });
      await loadAuthenticatedSession();
    } catch (err) {
      setExpenseFeedback({ type: "error", text: formatApiError(err, "Could not update expense.") });
    }
  };

  const handleDeleteExpense = async (exp) => {
    if (currentUser?.role !== "ADMIN") return;
    if (!window.confirm(`Delete expense "${exp.title}" (₹${exp.amount})?`)) return;
    setExpenseFeedback({ type: "", text: "" });
    try {
      await api.delete(`/expenses/${exp.id}/`);
      setExpenseFeedback({ type: "success", text: "Expense deleted." });
      await loadAuthenticatedSession();
    } catch (err) {
      setExpenseFeedback({ type: "error", text: formatApiError(err, "Could not delete expense.") });
    }
  };

  // ================= ADMIN-ONLY CRUD: PAYMENT LEDGER (ORDERS) =================
  const handleUpdateOrder = async (e) => {
    e.preventDefault();
    if (currentUser?.role !== "ADMIN" || !editingOrder) return;
    setLedgerFeedback({ type: "", text: "" });
    try {
      await api.patch(`/orders/${editingOrder.id}/`, {
        payment_mode: editingOrder.payment_mode,
        status: editingOrder.status,
        total_amount: Number(editingOrder.total_amount),
        note: (editingOrder.note || "").trim(),
      });
      setEditingOrder(null);
      setLedgerFeedback({ type: "success", text: "Ledger order updated." });
      await loadAuthenticatedSession();
    } catch (err) {
      setLedgerFeedback({ type: "error", text: formatApiError(err, "Could not update order.") });
    }
  };

  const handleDeleteOrder = async (order) => {
    if (currentUser?.role !== "ADMIN") return;
    if (!window.confirm(`Delete ledger order #${order.bill_number} (₹${order.total_amount})?`)) return;
    setLedgerFeedback({ type: "", text: "" });
    try {
      await api.delete(`/orders/${order.id}/`);
      setLedgerFeedback({ type: "success", text: `Deleted order #${order.bill_number}.` });
      await loadAuthenticatedSession();
    } catch (err) {
      setLedgerFeedback({ type: "error", text: formatApiError(err, "Could not delete order.") });
    }
  };

  // ================= ADMIN-ONLY CRUD: VOID REQUESTS =================
  const decideVoid = async (id, decision) => {
    if (currentUser?.role !== "ADMIN") return;
    setVoidFeedback({ type: "", text: "" });
    try {
      await api.post(`/voids/${id}/decide/`, { decision });
      setVoidFeedback({ type: "success", text: `Void request marked ${decision}.` });
      await loadAuthenticatedSession();
    } catch (err) {
      setVoidFeedback({ type: "error", text: formatApiError(err, "Could not process void.") });
    }
  };

  const handleUpdateVoid = async (e) => {
    e.preventDefault();
    if (currentUser?.role !== "ADMIN" || !editingVoid) return;
    setVoidFeedback({ type: "", text: "" });
    try {
      await api.patch(`/voids/${editingVoid.id}/`, {
        reason: editingVoid.reason.trim(),
        status: editingVoid.status,
      });
      setEditingVoid(null);
      setVoidFeedback({ type: "success", text: "Void request updated." });
      await loadAuthenticatedSession();
    } catch (err) {
      setVoidFeedback({ type: "error", text: formatApiError(err, "Could not update void.") });
    }
  };

  const handleDeleteVoid = async (voidItem) => {
    if (currentUser?.role !== "ADMIN") return;
    if (!window.confirm(`Delete void request #${voidItem.id}?`)) return;
    setVoidFeedback({ type: "", text: "" });
    try {
      await api.delete(`/voids/${voidItem.id}/`);
      setVoidFeedback({ type: "success", text: `Deleted void request #${voidItem.id}.` });
      await loadAuthenticatedSession();
    } catch (err) {
      setVoidFeedback({ type: "error", text: formatApiError(err, "Could not delete void.") });
    }
  };

  // ================= ADMIN ACCOUNTS CRUD =================
  const refreshAccounts = async () => {
    const res = await api.get("/staff/");
    setAccounts(res.data || []);
  };

  const handleCreateAccount = async (e) => {
    e.preventDefault();
    setAccountFeedback({ type: "", text: "" });
    setCreatingAccount(true);
    try {
      const effectiveSecret =
        (newAccountForm.password && newAccountForm.password.trim()) ||
        newAccountForm.counter_pin.trim();

      await api.post("/staff/", {
        role: newAccountForm.role,
        username: newAccountForm.username.trim(),
        full_name: newAccountForm.full_name.trim(),
        counter_pin: newAccountForm.counter_pin.trim(),
        password: effectiveSecret,
        is_active: true,
      });

      setNewAccountForm({
        role: newAccountForm.role,
        username: "",
        full_name: "",
        counter_pin: "",
        password: "",
      });
      setAccountFeedback({
        type: "success",
        text: `${newAccountForm.role === "ADMIN" ? "Admin" : "Counter Staff"} account created.`,
      });
      await refreshAccounts();
    } catch (err) {
      setAccountFeedback({
        type: "error",
        text: formatApiError(err, "Could not create account."),
      });
    } finally {
      setCreatingAccount(false);
    }
  };

  const handleSaveEditAccount = async (e) => {
    e.preventDefault();
    if (!editingAccount) return;
    setAccountFeedback({ type: "", text: "" });
    try {
      const payload = {
        username: editingAccount.username.trim(),
        full_name: editingAccount.full_name.trim(),
        role: editingAccount.role,
        counter_pin: editingAccount.counter_pin.trim(),
        is_active: editingAccount.is_active,
      };
      if (editingAccount.password && editingAccount.password.trim()) {
        payload.password = editingAccount.password.trim();
      }
      await api.patch(`/staff/${editingAccount.id}/`, payload);
      setEditingAccount(null);
      setAccountFeedback({ type: "success", text: "Account details updated." });
      await refreshAccounts();
    } catch (err) {
      setAccountFeedback({
        type: "error",
        text: formatApiError(err, "Update failed."),
      });
    }
  };

  const handleResetPin = async (acc) => {
    const nextPin = window.prompt(
      `Enter new PIN for ${acc.username} (${acc.role}):`,
      acc.counter_pin || ""
    );
    if (!nextPin || !nextPin.trim()) return;
    setAccountFeedback({ type: "", text: "" });
    try {
      await api.patch(`/staff/${acc.id}/`, {
        counter_pin: nextPin.trim(),
        password: nextPin.trim(),
      });
      setAccountFeedback({ type: "success", text: `PIN reset for ${acc.username}.` });
      await refreshAccounts();
    } catch (err) {
      setAccountFeedback({
        type: "error",
        text: formatApiError(err, "Could not reset PIN."),
      });
    }
  };

  const handleToggleActive = async (acc) => {
    setAccountFeedback({ type: "", text: "" });
    try {
      await api.patch(`/staff/${acc.id}/`, { is_active: !acc.is_active });
      setAccountFeedback({
        type: "success",
        text: `${acc.username} ${!acc.is_active ? "enabled" : "disabled"}.`,
      });
      await refreshAccounts();
    } catch (err) {
      setAccountFeedback({
        type: "error",
        text: formatApiError(err, "Status change failed."),
      });
    }
  };

  // ================= CATEGORIES & MENU CRUD =================
  const availableCategories = useMemo(() => {
    const set = new Set();
    menuItems.forEach((m) => {
      if (m.category) set.add(String(m.category).trim().toUpperCase());
    });
    if (set.size === 0) {
      BASE_CATEGORIES.forEach((c) => set.add(c));
    }
    return Array.from(set);
  }, [menuItems]);

  const filteredMenu = useMemo(() => {
    return menuItems.filter((item) => {
      const itemCat = String(item.category || "").toUpperCase();
      const matchesCat = activeCategory === "ALL" || itemCat === activeCategory;
      const matchesQuery =
        !searchQuery.trim() ||
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (item.subtitle || "").toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCat && matchesQuery;
    });
  }, [menuItems, activeCategory, searchQuery]);

  const adminFilteredMenu = useMemo(() => {
    if (adminMenuCategory === "ALL") return menuItems;
    return menuItems.filter(
      (item) => String(item.category || "").toUpperCase() === adminMenuCategory
    );
  }, [menuItems, adminMenuCategory]);

  const categoryCounts = useMemo(() => {
    const counts = { ALL: menuItems.length };
    availableCategories.forEach((cat) => {
      counts[cat] = menuItems.filter((i) => String(i.category || "").toUpperCase() === cat).length;
    });
    return counts;
  }, [menuItems, availableCategories]);

  // Rename Category Handler (Admin Only)
  const handleRenameCategory = async (e) => {
    e.preventDefault();
    if (!renamingCategory) return;
    const oldCat = renamingCategory.oldName.trim().toUpperCase();
    const newCat = renamingCategory.newName.trim().toUpperCase();
    if (!newCat || oldCat === newCat) {
      setRenamingCategory(null);
      return;
    }

    setRenamingLoading(true);
    setMenuFeedback({ type: "", text: "" });
    try {
      const res = await api.post("/menu/rename_category/", {
        old_category: oldCat,
        new_category: newCat,
      });
      setRenamingCategory(null);
      setAdminMenuCategory(newCat);
      setMenuFeedback({
        type: "success",
        text: `Renamed category "${oldCat}" to "${newCat}" (${res.data?.updated_count ?? 0} items updated).`,
      });
      await loadAuthenticatedSession();
    } catch (err) {
      setMenuFeedback({
        type: "error",
        text: formatApiError(err, "Could not rename category."),
      });
    } finally {
      setRenamingLoading(false);
    }
  };

  // Delete Category Modal & Handler (Admin Only)
  const openDeleteCategoryModal = (cat) => {
    const count = categoryCounts[cat] ?? 0;
    const otherCats = availableCategories.filter((c) => c !== cat);
    setDeletingCategory({
      name: cat,
      count,
      mode: count > 0 && otherCats.length > 0 ? "MOVE" : "DELETE",
      reassignTo: otherCats[0] || "",
    });
  };

  const handleDeleteCategory = async (e) => {
    e.preventDefault();
    if (!deletingCategory) return;

    setDeletingCategoryLoading(true);
    setMenuFeedback({ type: "", text: "" });
    try {
      const payload = { category: deletingCategory.name };
      if (deletingCategory.mode === "MOVE" && deletingCategory.reassignTo) {
        payload.reassign_to = deletingCategory.reassignTo;
      }

      const res = await api.post("/menu/delete_category/", payload);
      const removedCat = deletingCategory.name;
      setDeletingCategory(null);
      if (adminMenuCategory === removedCat) {
        setAdminMenuCategory("ALL");
      }
      if (activeCategory === removedCat) {
        setActiveCategory("ALL");
      }

      if (res.data?.action === "reassigned") {
        setMenuFeedback({
          type: "success",
          text: `Moved ${res.data.affected_count} item(s) from "${removedCat}" to "${res.data.reassign_to}".`,
        });
      } else {
        setMenuFeedback({
          type: "success",
          text: `Deleted category "${removedCat}" (${res.data?.deleted_count ?? 0} deleted, ${res.data?.archived_count ?? 0} archived).`,
        });
      }
      await loadAuthenticatedSession();
    } catch (err) {
      setMenuFeedback({
        type: "error",
        text: formatApiError(err, "Could not delete category."),
      });
    } finally {
      setDeletingCategoryLoading(false);
    }
  };

  const addItemToCart = (item) => {
    if (item.track_batch_stock && item.current_stock <= 0) {
      window.alert(`${item.name} batch stock is empty.`);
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
          imageUrl: item.imageUrl || resolveMenuImage(item),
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
    try {
      await api.post("/shifts/open_shift/", { opening_cash: openingFloat || "0" });
      const res = await api.post("/orders/", {
        payment_mode: mode,
        cash_tendered: mode === "CASH" ? Math.max(tenderedNum, subtotal) : subtotal,
        note: kitchenNote,
        items: cart.map((c) => ({ menu_item_id: c.menu_item_id, quantity: c.quantity })),
      });
      setTicketNumber((n) => n + 1);
      setCart([]);
      setKitchenNote("");
      setReceiptModal({ order: res.data, type: "BILL" });
      await loadAuthenticatedSession();
    } catch (err) {
      window.alert(err?.response?.data?.error || "Order settlement failed.");
    }
  };

  const handlePrintKot = () => {
    if (cart.length === 0) return;
    setReceiptModal({
      order: {
        bill_number: `KOT-${ticketNumber}`,
        payment_mode: "KOT",
        note: kitchenNote,
        items: cart,
      },
      type: "KOT",
    });
  };

  const submitVoidRequest = async (e) => {
    e.preventDefault();
    if (!voidForm.reason.trim()) return;
    const matchedOrder = orders.find(
      (o) =>
        o.bill_number.toLowerCase() === voidForm.order_ref.replace(/^#/, "").trim().toLowerCase()
    );
    if (!matchedOrder) {
      window.alert("Enter a valid Order / Bill number from recent orders.");
      return;
    }
    await api.post("/voids/", {
      order: matchedOrder.id,
      reason: `${voidForm.incident_type}: ${voidForm.reason.trim()}`,
    });
    setVoidForm({ order_ref: "", incident_type: "Counter Spillage / Breakage", reason: "" });
    await loadAuthenticatedSession();
    window.alert("Void request submitted for Admin approval.");
  };

  const handleBlindShiftClose = async (e) => {
    e.preventDefault();
    const shiftsRes = await api.get("/shifts/");
    const openShift = (shiftsRes.data || []).find((s) => s.is_open);
    if (!openShift) {
      window.alert("No open shift found for this staff user.");
      return;
    }
    await api.post(`/shifts/${openShift.id}/blind_close/`, {
      declared_closing_cash: blindClosingCash || "0",
    });
    setBlindClosingCash("");
    setShiftSubmittedMsg("Shift blind-closed and submitted for Admin review.");
  };

  const handleMenuImageChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) {
      setMenuImageFile(null);
      setMenuImagePreview("");
      return;
    }
    setMenuImageFile(file);
    setMenuImagePreview(URL.createObjectURL(file));
  };

  const handleAddMenuItem = async (e) => {
    e.preventDefault();
    const resolvedCategory =
      newMenuForm.category === "__CUSTOM__"
        ? newMenuForm.customCategory.trim().toUpperCase()
        : newMenuForm.category.trim().toUpperCase();

    if (!newMenuForm.name.trim() || !newMenuForm.price || !resolvedCategory) {
      setMenuFeedback({ type: "error", text: "Name, price, and category are required." });
      return;
    }

    setSavingMenu(true);
    setMenuFeedback({ type: "", text: "" });
    try {
      const qty = newMenuForm.track_batch_stock ? Number(newMenuForm.current_stock || 0) : 0;
      const formData = new FormData();
      formData.append("name", newMenuForm.name.trim());
      formData.append("category", resolvedCategory);
      formData.append("price", String(Number(newMenuForm.price)));
      formData.append("est_unit_cost", String(Number(newMenuForm.est_unit_cost || 0)));
      formData.append("track_batch_stock", newMenuForm.track_batch_stock ? "true" : "false");
      formData.append("current_stock", String(qty));
      formData.append("is_active", "true");
      if (menuImageFile) {
        formData.append("image", menuImageFile);
      }

      await api.post("/menu/", formData);

      setNewMenuForm({
        name: "",
        category: resolvedCategory,
        customCategory: "",
        price: "",
        est_unit_cost: "0",
        track_batch_stock: true,
        current_stock: "45",
      });
      setMenuImageFile(null);
      setMenuImagePreview("");
      setMenuFeedback({
        type: "success",
        text: `Added "${newMenuForm.name.trim()}" under category ${resolvedCategory}.`,
      });
      await loadAuthenticatedSession();
    } catch (err) {
      setMenuFeedback({
        type: "error",
        text: formatApiError(err, "Could not add menu item."),
      });
    } finally {
      setSavingMenu(false);
    }
  };

  const openEditMenuModal = (item) => {
    setEditingMenu({
      id: item.id,
      name: item.name,
      category: String(item.category || "BAKERY").toUpperCase(),
      customCategory: "",
      price: String(item.price),
      est_unit_cost: String(item.est_unit_cost || 0),
      track_batch_stock: Boolean(item.track_batch_stock),
      current_stock: String(item.current_stock ?? 0),
    });
    setEditMenuImageFile(null);
    setEditMenuImagePreview(item.imageUrl || resolveMenuImage(item) || "");
  };

  const handleUpdateMenuItem = async (e) => {
    e.preventDefault();
    if (!editingMenu) return;
    const resolvedCategory =
      editingMenu.category === "__CUSTOM__"
        ? editingMenu.customCategory.trim().toUpperCase()
        : editingMenu.category.trim().toUpperCase();

    if (!resolvedCategory) {
      setMenuFeedback({ type: "error", text: "Category cannot be empty." });
      return;
    }

    setUpdatingMenu(true);
    setMenuFeedback({ type: "", text: "" });
    try {
      const qty = editingMenu.track_batch_stock ? Number(editingMenu.current_stock || 0) : 0;
      const formData = new FormData();
      formData.append("name", editingMenu.name.trim());
      formData.append("category", resolvedCategory);
      formData.append("price", String(Number(editingMenu.price)));
      formData.append("est_unit_cost", String(Number(editingMenu.est_unit_cost || 0)));
      formData.append("track_batch_stock", editingMenu.track_batch_stock ? "true" : "false");
      formData.append("current_stock", String(qty));
      if (editMenuImageFile) {
        formData.append("image", editMenuImageFile);
      }

      await api.patch(`/menu/${editingMenu.id}/`, formData);

      setEditingMenu(null);
      setEditMenuImageFile(null);
      setEditMenuImagePreview("");
      setMenuFeedback({ type: "success", text: "Menu item & batch stock updated." });
      await loadAuthenticatedSession();
    } catch (err) {
      setMenuFeedback({
        type: "error",
        text: formatApiError(err, "Failed to update menu item."),
      });
    } finally {
      setUpdatingMenu(false);
    }
  };

  const handleDeleteMenuItem = async (item) => {
    const ok = window.confirm(`Delete "${item.name}" from Menu & Batch Stock?`);
    if (!ok) return;
    setMenuFeedback({ type: "", text: "" });
    try {
      await api.delete(`/menu/${item.id}/`);
      setMenuFeedback({ type: "success", text: `Deleted "${item.name}".` });
      await loadAuthenticatedSession();
    } catch (err) {
      setMenuFeedback({
        type: "error",
        text: formatApiError(err, "Could not delete menu item."),
      });
    }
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
    await writeEscPosText(blePrinter.characteristic, text);
  };

  const exportLedgerCsv = () => {
    const header = "Bill Number,Time,Staff,Payment Mode,Status,Total (INR)\n";
    const rows = orders
      .map((o) => `${o.bill_number},${o.time},${o.staff},${o.payment_mode},${o.status},${o.total_amount}`)
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "parunthumpara-ledger.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!currentUser) {
    return (
      <div className="min-h-screen bg-[#0B1F19] text-[#F7F3EB] flex items-center justify-center p-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-md bg-[#111615] border border-[#D4AF37]/40 rounded-3xl p-8 shadow-2xl space-y-5"
        >
          <div>
            <div className="text-xs uppercase tracking-widest text-[#D4AF37] font-bold">
              Parunthumpara • Idukki, Kerala
            </div>
            <h1 className="text-2xl font-extrabold mt-1">Parunthumpara Juice &amp; Bake</h1>
            <p className="text-xs text-[#9FB3AC] mt-1">
              Sign in with your assigned Admin or Staff account.
            </p>
          </div>

          {authError && (
            <div className="p-3 rounded-xl bg-red-950/70 border border-red-500/40 text-xs text-red-200">
              {authError}
            </div>
          )}

          <div>
            <label className="block text-xs text-[#9FB3AC] mb-1.5">Username</label>
            <input
              type="text"
              required
              autoComplete="username"
              placeholder="Enter username"
              value={credentials.username}
              onChange={(e) => setCredentials({ ...credentials, username: e.target.value })}
              className="w-full px-4 py-3 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-sm text-[#F7F3EB] focus:outline-none focus:border-[#D4AF37]"
            />
          </div>

          <div>
            <label className="block text-xs text-[#9FB3AC] mb-1.5">Password / PIN</label>
            <input
              type="password"
              required
              autoComplete="current-password"
              placeholder="Enter password or PIN"
              value={credentials.password}
              onChange={(e) => setCredentials({ ...credentials, password: e.target.value })}
              className="w-full px-4 py-3 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-sm text-[#F7F3EB] focus:outline-none focus:border-[#D4AF37]"
            />
          </div>

          <button
            type="submit"
            disabled={authLoading}
            className="w-full py-3.5 rounded-xl bg-[#D4AF37] text-[#0B1F19] font-extrabold text-sm hover:brightness-110 disabled:opacity-60 cursor-pointer"
          >
            {authLoading ? "Signing In..." : "Sign In"}
          </button>
        </form>

        <RightCalculator isOpen={calcOpen} setIsOpen={setCalcOpen} />
      </div>
    );
  }

  const isAdmin = currentUser.role === "ADMIN";
  const staffAccounts = accounts.filter((a) => a.role === "USER");
  const adminAccounts = accounts.filter((a) => a.role === "ADMIN");

  const filteredLedgerOrders = orders.filter((o) => {
    const matchesMode = ledgerFilter === "ALL" || o.payment_mode === ledgerFilter;
    const matchesSearch =
      !ledgerSearch.trim() ||
      o.bill_number.toLowerCase().includes(ledgerSearch.toLowerCase()) ||
      (o.staff || "").toLowerCase().includes(ledgerSearch.toLowerCase());
    return matchesMode && matchesSearch;
  });

  return (
    <div className="min-h-screen bg-[#0B1F19] text-[#F7F3EB] flex flex-col">
      <header className="bg-[#111615] border-b border-[#D4AF37]/30 px-4 lg:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-extrabold text-base lg:text-lg">Parunthumpara Juice &amp; Bake</span>
            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#152822] text-[#D4AF37] border border-[#D4AF37]/40 font-bold">
              {isAdmin ? "ADMIN" : "USER (STAFF)"}
            </span>
            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold">
              {printerStatus}
            </span>
          </div>
          <div className="text-xs text-[#9FB3AC]">
            Signed in as {currentUser.full_name || currentUser.username} ({currentUser.username})
          </div>
        </div>

        <nav className="flex items-center gap-1.5 flex-wrap">
          {!isAdmin ? (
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
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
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
                { id: "voids", label: "Voids" },
                { id: "staff", label: "Staff & Users" },
              ].map((t) => (
                <button
                  type="button"
                  key={t.id}
                  onClick={() => setAdminTab(t.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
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

        <button
          type="button"
          onClick={handleLogout}
          className="px-3 py-2 rounded-xl text-xs font-bold bg-red-950/60 text-red-200 border border-red-800/40 hover:bg-red-900/60 flex items-center gap-1.5 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Logout
        </button>
      </header>

      <main className="flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto space-y-6">
        {/* ================= STAFF ("USER") WORKSPACE ================= */}
        {!isAdmin && staffTab === "pos" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-2 bg-[#111615] border border-[#D4AF37]/25 rounded-2xl p-3 space-y-1.5 h-fit">
              <div className="text-[10px] uppercase tracking-widest text-[#9FB3AC] font-bold px-2 py-1">
                CATEGORIES
              </div>
              <button
                type="button"
                onClick={() => setActiveCategory("ALL")}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold cursor-pointer ${
                  activeCategory === "ALL"
                    ? "bg-[#D4AF37] text-[#0B1F19]"
                    : "text-[#F7F3EB] hover:bg-[#152822]"
                }`}
              >
                <span>All Items</span>
                <span>{categoryCounts.ALL ?? 0}</span>
              </button>
              {availableCategories.map((cat) => (
                <button
                  type="button"
                  key={cat}
                  onClick={() => setActiveCategory(cat)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold cursor-pointer ${
                    activeCategory === cat
                      ? "bg-[#D4AF37] text-[#0B1F19]"
                      : "text-[#F7F3EB] hover:bg-[#152822]"
                  }`}
                >
                  <span className="truncate">{cat}</span>
                  <span>{categoryCounts[cat] ?? 0}</span>
                </button>
              ))}
            </div>

            <div className="lg:col-span-6 space-y-4">
              <div className="flex items-center gap-2 bg-[#111615] border border-[#D4AF37]/25 rounded-2xl p-3">
                <Search className="w-4 h-4 text-[#9FB3AC] ml-1" />
                <input
                  type="text"
                  placeholder="Search fresh juices, shakes, or homemade bakes..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full px-2 py-1.5 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/20 text-xs text-[#F7F3EB]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
                {filteredMenu.map((item) => {
                  const imgSrc = item.imageUrl || resolveMenuImage(item);
                  return (
                    <button
                      type="button"
                      key={item.id}
                      onClick={() => addItemToCart(item)}
                      className="text-left bg-[#111615] hover:bg-[#152822] border border-[#D4AF37]/25 rounded-2xl overflow-hidden flex flex-col justify-between cursor-pointer group"
                    >
                      <div className="w-full h-32 bg-[#0B1F19] border-b border-[#D4AF37]/15 relative overflow-hidden flex items-center justify-center">
                        {imgSrc ? (
                          <img
                            src={imgSrc}
                            alt={item.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                          />
                        ) : (
                          <span className="text-[11px] uppercase tracking-widest text-[#9FB3AC]/70 font-semibold">
                            {item.category}
                          </span>
                        )}
                        {item.track_batch_stock && (
                          <span className="absolute top-2 right-2 text-[10px] px-2 py-0.5 rounded-md bg-[#0B1F19]/90 text-emerald-300 border border-emerald-500/30 font-bold">
                            {item.current_stock} left
                          </span>
                        )}
                      </div>

                      <div className="p-3.5 flex-1 flex flex-col justify-between">
                        <div>
                          <span className="text-[10px] uppercase text-[#9FB3AC]">{item.category}</span>
                          <div className="font-bold text-sm mt-0.5 line-clamp-1">{item.name}</div>
                        </div>
                        <div className="flex items-center justify-between mt-3 pt-2 border-t border-[#D4AF37]/10">
                          <span className="text-[#D4AF37] font-extrabold text-sm">₹{item.price}</span>
                          <span className="text-[11px] px-2.5 py-1 rounded-lg bg-[#152822] font-semibold">
                            + Add
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-4 bg-[#111615] border border-[#D4AF37]/35 rounded-2xl p-5 flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-center justify-between pb-3 border-b border-[#D4AF37]/20">
                  <div>
                    <div className="text-[10px] uppercase tracking-widest text-[#D4AF37] font-bold">
                      Live Order Settlement
                    </div>
                    <h2 className="font-extrabold text-base">Ticket #PJB-{ticketNumber}</h2>
                  </div>
                  <label className="text-xs text-[#9FB3AC] flex items-center gap-1">
                    Float ₹
                    <input
                      type="number"
                      value={openingFloat}
                      onChange={(e) => setOpeningFloat(e.target.value)}
                      className="w-20 px-2 py-1 rounded bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
                    />
                  </label>
                </div>

                <div className="mt-3 space-y-2 max-h-56 overflow-y-auto">
                  {cart.length === 0 ? (
                    <div className="text-center py-8 text-xs text-[#9FB3AC]">
                      Tap items to add to ticket
                    </div>
                  ) : (
                    cart.map((c) => (
                      <div
                        key={c.menu_item_id}
                        className="flex items-center justify-between bg-[#0B1F19] border border-[#D4AF37]/15 rounded-xl px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0 pr-2">
                          {c.imageUrl && (
                            <img
                              src={c.imageUrl}
                              alt={c.name}
                              className="w-8 h-8 rounded-lg object-cover shrink-0 border border-[#D4AF37]/25"
                            />
                          )}
                          <span className="font-bold truncate">{c.name}</span>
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

                <input
                  type="text"
                  placeholder="Kitchen / customer note..."
                  value={kitchenNote}
                  onChange={(e) => setKitchenNote(e.target.value)}
                  className="mt-3 w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/20 text-xs text-[#F7F3EB]"
                />
              </div>

              <div className="pt-3 border-t border-[#D4AF37]/20 space-y-3">
                <div className="flex justify-between text-base font-extrabold">
                  <span>Total Payable</span>
                  <span className="text-[#D4AF37]">₹{subtotal.toFixed(2)}</span>
                </div>

                <div className="bg-[#0B1F19] border border-[#D4AF37]/20 rounded-xl p-2.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-[#9FB3AC]">Cash Tendered (₹)</span>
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
                        className="py-1 rounded bg-[#152822] text-xs font-bold text-[#D4AF37] cursor-pointer"
                      >
                        +₹{amt}
                      </button>
                    ))}
                  </div>
                  <div className="flex justify-between text-xs pt-1 border-t border-[#D4AF37]/10">
                    <span className="text-[#9FB3AC]">Change</span>
                    <span className="font-bold text-emerald-300">₹{changeDue.toFixed(2)}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handlePrintKot}
                  disabled={cart.length === 0}
                  className="w-full py-2 rounded-xl bg-[#152822] border border-[#D4AF37]/30 text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-[#D4AF37]" />
                  Print KOT (58mm)
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={cart.length === 0}
                    onClick={() => settleTicket("ONLINE")}
                    className="py-3 rounded-xl bg-emerald-500 text-[#0B1F19] font-extrabold text-xs disabled:opacity-40 cursor-pointer"
                  >
                    Pay Online (UPI)
                  </button>
                  <button
                    type="button"
                    disabled={cart.length === 0}
                    onClick={() => settleTicket("CASH")}
                    className="py-3 rounded-xl bg-[#D4AF37] text-[#0B1F19] font-extrabold text-xs disabled:opacity-40 cursor-pointer"
                  >
                    Pay Cash
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {!isAdmin && staffTab === "kot" && (
          <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-4">
            <h2 className="font-extrabold text-base">Recent Bills &amp; 58mm Slip Preview</h2>
            <div className="space-y-2.5">
              {orders.map((o) => (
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
            </div>
          </div>
        )}

        {!isAdmin && staffTab === "shift" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={handleBlindShiftClose}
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
              {shiftSubmittedMsg && (
                <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-200">
                  {shiftSubmittedMsg}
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
              onSubmit={submitVoidRequest}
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
        )}

        {!isAdmin && staffTab === "settings" && (
          <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-6 max-w-lg space-y-4">
            <div className="flex items-center gap-2 text-[#D4AF37] font-extrabold">
              <Bluetooth className="w-5 h-5" />
              <span>58mm Thermal Printer Settings</span>
            </div>
            <p className="text-xs text-[#9FB3AC]">
              Preview 58mm receipts on screen without a printer, or connect a 58mm BLE printer.
            </p>
            <button
              type="button"
              onClick={handlePairBlePrinter}
              className="px-4 py-2.5 rounded-xl bg-[#D4AF37] text-[#0B1F19] font-bold text-xs cursor-pointer"
            >
              Pair New Printer (BLE)
            </button>
          </div>
        )}

        {/* ================= CUSTOM ADMIN WORKSPACE ================= */}
        {isAdmin && adminTab === "pnl" && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold">Profit &amp; Loss Overview</h2>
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
                <div className="text-xs text-[#9FB3AC]">Cash Sales</div>
                <div className="text-2xl font-extrabold text-amber-300 mt-1">
                  ₹{pnlSummary?.cash_revenue ?? 0}
                </div>
              </div>
              <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-4">
                <div className="text-xs text-[#9FB3AC]">Online / UPI Sales</div>
                <div className="text-2xl font-extrabold text-emerald-300 mt-1">
                  ₹{pnlSummary?.online_revenue ?? 0}
                </div>
              </div>
              <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-4">
                <div className="text-xs text-[#9FB3AC]">Gross Revenue</div>
                <div className="text-2xl font-extrabold mt-1">
                  ₹{pnlSummary?.gross_revenue ?? 0}
                </div>
              </div>
              <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-4">
                <div className="text-xs text-[#9FB3AC]">Shop Expenses</div>
                <div className="text-2xl font-extrabold text-red-300 mt-1">
                  ₹{pnlSummary?.total_expenses ?? 0}
                </div>
              </div>
              <div className="bg-[#111615] border border-[#D4AF37]/50 rounded-2xl p-4">
                <div className="text-xs text-[#9FB3AC]">Net Profit &amp; Margin</div>
                <div className="text-2xl font-extrabold text-[#D4AF37] mt-1">
                  ₹{pnlSummary?.net_profit ?? 0} ({pnlSummary?.margin_percent ?? 0}%)
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ADMIN: Recorded Expenses FULL CRUD */}
        {isAdmin && adminTab === "expenses" && (
          <div className="space-y-4">
            {expenseFeedback.text && (
              <div
                className={`p-3.5 rounded-2xl border text-xs font-semibold ${
                  expenseFeedback.type === "error"
                    ? "bg-red-950/70 border-red-500/40 text-red-200"
                    : "bg-emerald-500/15 border-emerald-500/35 text-emerald-200"
                }`}
              >
                {expenseFeedback.text}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={handleAddExpense}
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
                            onClick={() => handleDeleteExpense(exp)}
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
          </div>
        )}

        {/* ADMIN: Menu & Batch Stock WITH CATEGORY FILTER BAR + EDIT & DELETE CATEGORY */}
        {isAdmin && adminTab === "menu" && (
          <div className="space-y-4">
            {menuFeedback.text && (
              <div
                className={`p-3.5 rounded-2xl border text-xs font-semibold ${
                  menuFeedback.type === "error"
                    ? "bg-red-950/70 border-red-500/40 text-red-200"
                    : "bg-emerald-500/15 border-emerald-500/35 text-emerald-200"
                }`}
              >
                {menuFeedback.text}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={handleAddMenuItem}
                className="lg:col-span-4 bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-3.5 h-fit"
              >
                <h2 className="font-extrabold text-base">Add Menu Item / Cake Batch</h2>

                <div>
                  <label className="block text-xs text-[#9FB3AC] mb-1">
                    Product Image (Shown on Staff POS)
                  </label>
                  <label className="flex flex-col items-center justify-center w-full h-28 rounded-xl bg-[#0B1F19] border border-dashed border-[#D4AF37]/40 hover:border-[#D4AF37] cursor-pointer overflow-hidden relative">
                    {menuImagePreview ? (
                      <img
                        src={menuImagePreview}
                        alt="Item preview"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="flex flex-col items-center text-[#9FB3AC] text-xs gap-1">
                        <ImagePlus className="w-5 h-5 text-[#D4AF37]" />
                        <span>Upload Juice / Shake / Cake Image</span>
                      </div>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleMenuImageChange}
                      className="hidden"
                    />
                  </label>
                  {menuImagePreview && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuImageFile(null);
                        setMenuImagePreview("");
                      }}
                      className="mt-1 text-[11px] text-red-300 underline cursor-pointer"
                    >
                      Clear selected image
                    </button>
                  )}
                </div>

                <input
                  type="text"
                  required
                  placeholder="Item Name (e.g., Mint Mojito or Plum Cake)"
                  value={newMenuForm.name}
                  onChange={(e) => setNewMenuForm({ ...newMenuForm, name: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
                />

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-[#9FB3AC] mb-1">Category</label>
                    <select
                      value={newMenuForm.category}
                      onChange={(e) =>
                        setNewMenuForm({ ...newMenuForm, category: e.target.value })
                      }
                      className="w-full px-3 py-2.5 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
                    >
                      {availableCategories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                      <option value="__CUSTOM__">+ Custom Category...</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#9FB3AC] mb-1">Price (₹)</label>
                    <input
                      type="number"
                      required
                      placeholder="Price (₹)"
                      value={newMenuForm.price}
                      onChange={(e) => setNewMenuForm({ ...newMenuForm, price: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
                    />
                  </div>
                </div>

                {newMenuForm.category === "__CUSTOM__" && (
                  <div>
                    <label className="block text-[11px] text-[#D4AF37] mb-1">
                      Create New Category Name
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g., MOJITO, BROWNIE, SNACKS"
                      value={newMenuForm.customCategory}
                      onChange={(e) =>
                        setNewMenuForm({ ...newMenuForm, customCategory: e.target.value })
                      }
                      className="w-full px-3 py-2.5 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/50 text-xs text-[#F7F3EB]"
                    />
                  </div>
                )}

                <input
                  type="number"
                  placeholder="Est. Cost per Unit (₹)"
                  value={newMenuForm.est_unit_cost}
                  onChange={(e) => setNewMenuForm({ ...newMenuForm, est_unit_cost: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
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
                    className="w-full px-3 py-2.5 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
                  />
                )}

                <button
                  type="submit"
                  disabled={savingMenu}
                  className="w-full py-3 rounded-xl bg-[#D4AF37] text-[#0B1F19] font-extrabold text-xs hover:brightness-110 disabled:opacity-50 cursor-pointer"
                >
                  {savingMenu ? "Saving Item..." : "Save Menu Item"}
                </button>
              </form>

              {/* Right Panel: Category Filter Bar + Edit/Delete Category + Filtered Table */}
              <div className="lg:col-span-8 bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-4 overflow-x-auto">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-extrabold text-base">
                    Menu &amp; Batch Stock ({adminFilteredMenu.length})
                  </h2>

                  {adminMenuCategory !== "ALL" && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setRenamingCategory({
                            oldName: adminMenuCategory,
                            newName: adminMenuCategory,
                          })
                        }
                        className="px-3 py-1.5 rounded-xl bg-[#152822] hover:bg-[#1e3830] border border-[#D4AF37]/40 text-xs font-bold text-[#D4AF37] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Tag className="w-3.5 h-3.5" />
                        Edit &ldquo;{adminMenuCategory}&rdquo; Name
                      </button>
                      <button
                        type="button"
                        onClick={() => openDeleteCategoryModal(adminMenuCategory)}
                        className="px-3 py-1.5 rounded-xl bg-red-950/70 hover:bg-red-900/80 border border-red-800/40 text-xs font-bold text-red-200 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete &ldquo;{adminMenuCategory}&rdquo;
                      </button>
                    </div>
                  )}
                </div>

                {/* Category Filter Buttons on Top of Table */}
                <div className="flex flex-wrap items-center gap-2 pb-2 border-b border-[#D4AF37]/15">
                  <button
                    type="button"
                    onClick={() => setAdminMenuCategory("ALL")}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition ${
                      adminMenuCategory === "ALL"
                        ? "bg-[#D4AF37] text-[#0B1F19]"
                        : "bg-[#152822] text-[#F7F3EB] hover:bg-[#1e3830]"
                    }`}
                  >
                    All ({categoryCounts.ALL ?? 0})
                  </button>
                  {availableCategories.map((cat) => (
                    <div key={cat} className="inline-flex items-center">
                      <button
                        type="button"
                        onClick={() => setAdminMenuCategory(cat)}
                        className={`px-3 py-1.5 rounded-l-xl text-xs font-bold cursor-pointer transition ${
                          adminMenuCategory === cat
                            ? "bg-[#D4AF37] text-[#0B1F19]"
                            : "bg-[#152822] text-[#F7F3EB] hover:bg-[#1e3830]"
                        }`}
                      >
                        {cat} ({categoryCounts[cat] ?? 0})
                      </button>
                      <button
                        type="button"
                        title={`Rename ${cat}`}
                        onClick={() => setRenamingCategory({ oldName: cat, newName: cat })}
                        className={`px-2 py-1.5 border-l border-[#0B1F19]/40 text-xs cursor-pointer transition ${
                          adminMenuCategory === cat
                            ? "bg-[#c49f2c] text-[#0B1F19]"
                            : "bg-[#10201b] text-[#D4AF37] hover:bg-[#1e3830]"
                        }`}
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        title={`Delete ${cat}`}
                        onClick={() => openDeleteCategoryModal(cat)}
                        className={`px-2 py-1.5 rounded-r-xl border-l border-[#0B1F19]/40 text-xs cursor-pointer transition ${
                          adminMenuCategory === cat
                            ? "bg-red-700 text-white hover:bg-red-600"
                            : "bg-red-950/70 text-red-300 hover:bg-red-900/80"
                        }`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>

                <table className="w-full text-xs text-left">
                  <thead className="text-[#9FB3AC] border-b border-[#D4AF37]/20">
                    <tr>
                      <th className="py-2">Photo</th>
                      <th>Item</th>
                      <th>Category</th>
                      <th>Price</th>
                      <th>Batch Stock</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D4AF37]/10">
                    {adminFilteredMenu.map((m) => {
                      const imgSrc = m.imageUrl || resolveMenuImage(m);
                      return (
                        <tr key={m.id}>
                          <td className="py-2">
                            {imgSrc ? (
                              <img
                                src={imgSrc}
                                alt={m.name}
                                className="w-11 h-11 rounded-lg object-cover border border-[#D4AF37]/25"
                              />
                            ) : (
                              <div className="w-11 h-11 rounded-lg bg-[#0B1F19] border border-[#D4AF37]/15 flex items-center justify-center text-[9px] text-[#9FB3AC]">
                                NO IMG
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 font-bold">{m.name}</td>
                          <td>
                            <span className="px-2 py-0.5 rounded bg-[#152822] text-[#D4AF37] font-semibold text-[10px]">
                              {m.category}
                            </span>
                          </td>
                          <td className="text-[#D4AF37] font-bold">₹{m.price}</td>
                          <td>
                            {m.track_batch_stock ? `${m.current_stock} left` : "Prep / Juice"}
                          </td>
                          <td className="text-right space-x-1.5 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openEditMenuModal(m)}
                              className="px-2.5 py-1 rounded bg-[#152822] hover:bg-[#1e3830] text-[#F7F3EB] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3 text-[#D4AF37]" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteMenuItem(m)}
                              className="px-2.5 py-1 rounded bg-red-950/70 hover:bg-red-900/80 text-red-200 border border-red-800/40 font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              Delete
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {adminFilteredMenu.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-[#9FB3AC]">
                          No products in &ldquo;{adminMenuCategory}&rdquo; yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ADMIN: Cash vs. Online Payment Ledger FULL CRUD */}
        {isAdmin && adminTab === "ledger" && (
          <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-4">
            {ledgerFeedback.text && (
              <div
                className={`p-3 rounded-xl border text-xs font-semibold ${
                  ledgerFeedback.type === "error"
                    ? "bg-red-950/70 border-red-500/40 text-red-200"
                    : "bg-emerald-500/15 border-emerald-500/35 text-emerald-200"
                }`}
              >
                {ledgerFeedback.text}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-extrabold text-base">Cash vs. Online Payment Ledger</h2>
              <div className="flex items-center gap-2">
                {["ALL", "ONLINE", "CASH"].map((mode) => (
                  <button
                    type="button"
                    key={mode}
                    onClick={() => setLedgerFilter(mode)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      ledgerFilter === mode ? "bg-[#D4AF37] text-[#0B1F19]" : "bg-[#152822]"
                    }`}
                  >
                    {mode}
                  </button>
                ))}
                <input
                  type="text"
                  placeholder="Search bill or staff..."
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
                    <th className="py-2">Bill #</th>
                    <th>Staff</th>
                    <th>Mode</th>
                    <th>Status</th>
                    <th className="text-right">Total (₹)</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D4AF37]/10">
                  {filteredLedgerOrders.map((o) => (
                    <tr key={o.id}>
                      <td className="py-2.5 font-mono font-bold">{o.bill_number}</td>
                      <td>{o.staff}</td>
                      <td>{o.payment_mode}</td>
                      <td>{o.status}</td>
                      <td className="text-right font-extrabold text-[#D4AF37]">₹{o.total_amount}</td>
                      <td className="text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setEditingOrder({ ...o })}
                          className="px-2.5 py-1 rounded bg-[#152822] hover:bg-[#1e3830] text-[#F7F3EB] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3 text-[#D4AF37]" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteOrder(o)}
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
        )}

        {/* ADMIN: Void Requests FULL CRUD */}
        {isAdmin && adminTab === "voids" && (
          <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-3">
            <h2 className="font-extrabold text-base">Void Requests ({voids.length})</h2>
            {voidFeedback.text && (
              <div
                className={`p-3 rounded-xl border text-xs font-semibold ${
                  voidFeedback.type === "error"
                    ? "bg-red-950/70 border-red-500/40 text-red-200"
                    : "bg-emerald-500/15 border-emerald-500/35 text-emerald-200"
                }`}
              >
                {voidFeedback.text}
              </div>
            )}
            {voids.map((v) => (
              <div
                key={v.id}
                className="flex flex-wrap items-center justify-between gap-2 bg-[#0B1F19] border border-[#D4AF37]/20 rounded-xl p-3.5 text-xs"
              >
                <div>
                  <span className="font-bold text-[#D4AF37]">Order #{v.order}</span> — {v.reason}{" "}
                  <span className="text-[#9FB3AC]">({v.status})</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {v.status === "PENDING" && (
                    <>
                      <button
                        type="button"
                        onClick={() => decideVoid(v.id, "APPROVED")}
                        className="px-3 py-1 rounded-lg bg-emerald-500 text-[#0B1F19] font-bold cursor-pointer"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => decideVoid(v.id, "REJECTED")}
                        className="px-3 py-1 rounded-lg bg-red-800 text-white font-bold cursor-pointer"
                      >
                        Reject
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setEditingVoid({ ...v })}
                    className="px-2.5 py-1 rounded-lg bg-[#152822] text-[#F7F3EB] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3 text-[#D4AF37]" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteVoid(v)}
                    className="px-2.5 py-1 rounded-lg bg-red-950/70 text-red-200 border border-red-800/40 font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* STAFF & USERS */}
        {isAdmin && adminTab === "staff" && (
          <div className="space-y-6">
            {accountFeedback.text && (
              <div
                className={`p-3.5 rounded-2xl border text-xs font-semibold ${
                  accountFeedback.type === "error"
                    ? "bg-red-950/70 border-red-500/40 text-red-200"
                    : "bg-emerald-500/15 border-emerald-500/35 text-emerald-200"
                }`}
              >
                {accountFeedback.text}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={handleCreateAccount}
                className="lg:col-span-4 bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-3.5 h-fit"
              >
                <div className="flex items-center gap-2 text-[#D4AF37] font-extrabold text-base">
                  <UserPlus className="w-4 h-4" />
                  <span>Create Staff or Admin</span>
                </div>
                <p className="text-xs text-[#9FB3AC]">
                  Add a new Counter Staff (USER) or Shop Admin (ADMIN) account with PIN &amp; login credentials.
                </p>

                <div>
                  <label className="block text-xs text-[#9FB3AC] mb-1">Account Role</label>
                  <select
                    value={newAccountForm.role}
                    onChange={(e) => setNewAccountForm({ ...newAccountForm, role: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
                  >
                    <option value="USER">Counter Staff (USER)</option>
                    <option value="ADMIN">Admin (ADMIN)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-[#9FB3AC] mb-1">Username</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., arun_counter01 or admin_2"
                    value={newAccountForm.username}
                    onChange={(e) => setNewAccountForm({ ...newAccountForm, username: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
                  />
                </div>

                <div>
                  <label className="block text-xs text-[#9FB3AC] mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g., Arun K."
                    value={newAccountForm.full_name}
                    onChange={(e) => setNewAccountForm({ ...newAccountForm, full_name: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#9FB3AC] mb-1">Counter PIN</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g., 4821"
                      value={newAccountForm.counter_pin}
                      onChange={(e) =>
                        setNewAccountForm({ ...newAccountForm, counter_pin: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#9FB3AC] mb-1">Password</label>
                    <input
                      type="password"
                      placeholder="Defaults to PIN"
                      value={newAccountForm.password}
                      onChange={(e) =>
                        setNewAccountForm({ ...newAccountForm, password: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={creatingAccount}
                  className="w-full py-3 rounded-xl bg-[#D4AF37] text-[#0B1F19] font-extrabold text-xs hover:brightness-110 disabled:opacity-50 cursor-pointer"
                >
                  {creatingAccount ? "Creating..." : "Create Account"}
                </button>
              </form>

              <div className="lg:col-span-8 space-y-6">
                <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-3">
                  <div className="flex items-center gap-2 font-extrabold text-base">
                    <Users className="w-4 h-4 text-[#D4AF37]" />
                    <span>Manage Counter Staff ({staffAccounts.length})</span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="text-[#9FB3AC] border-b border-[#D4AF37]/20">
                        <tr>
                          <th className="py-2">Username</th>
                          <th>Name</th>
                          <th>PIN</th>
                          <th>Status</th>
                          <th className="text-right">Manage</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#D4AF37]/10">
                        {staffAccounts.map((acc) => (
                          <tr key={acc.id}>
                            <td className="py-2.5 font-mono font-bold">{acc.username}</td>
                            <td>{acc.full_name || "—"}</td>
                            <td className="font-mono text-[#D4AF37]">{acc.counter_pin || "••••"}</td>
                            <td>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  acc.is_active
                                    ? "bg-emerald-500/20 text-emerald-300"
                                    : "bg-red-500/20 text-red-300"
                                }`}
                              >
                                {acc.is_active ? "ACTIVE" : "DISABLED"}
                              </span>
                            </td>
                            <td className="text-right space-x-1.5 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setEditingAccount({ ...acc, password: "" })}
                                className="px-2.5 py-1 rounded bg-[#152822] hover:bg-[#1e3830] text-[#F7F3EB] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Edit3 className="w-3 h-3 text-[#D4AF37]" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleResetPin(acc)}
                                className="px-2.5 py-1 rounded bg-[#152822] hover:bg-[#1e3830] text-[#D4AF37] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <KeyRound className="w-3 h-3" />
                                Reset PIN
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleActive(acc)}
                                className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                                  acc.is_active
                                    ? "bg-red-950/70 text-red-200 border border-red-800/40"
                                    : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                                }`}
                              >
                                {acc.is_active ? "Disable" : "Enable"}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="bg-[#111615] border border-[#D4AF37]/30 rounded-2xl p-5 space-y-3">
                  <div className="flex items-center gap-2 font-extrabold text-base">
                    <Shield className="w-4 h-4 text-[#D4AF37]" />
                    <span>Manage Admin Accounts ({adminAccounts.length})</span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="text-[#9FB3AC] border-b border-[#D4AF37]/20">
                        <tr>
                          <th className="py-2">Admin Username</th>
                          <th>Name</th>
                          <th>PIN</th>
                          <th>Status</th>
                          <th className="text-right">Manage</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#D4AF37]/10">
                        {adminAccounts.map((acc) => {
                          const isSelf = acc.id === currentUser.id;
                          return (
                            <tr key={acc.id}>
                              <td className="py-2.5 font-mono font-bold">
                                {acc.username}{" "}
                                {isSelf && (
                                  <span className="text-[10px] text-[#D4AF37] ml-1">(You)</span>
                                )}
                              </td>
                              <td>{acc.full_name || "—"}</td>
                              <td className="font-mono text-[#D4AF37]">
                                {acc.counter_pin || "••••"}
                              </td>
                              <td>
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                    acc.is_active
                                      ? "bg-emerald-500/20 text-emerald-300"
                                      : "bg-red-500/20 text-red-300"
                                  }`}
                                >
                                  {acc.is_active ? "ACTIVE" : "DISABLED"}
                                </span>
                              </td>
                              <td className="text-right space-x-1.5 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => setEditingAccount({ ...acc, password: "" })}
                                  className="px-2.5 py-1 rounded bg-[#152822] hover:bg-[#1e3830] text-[#F7F3EB] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Edit3 className="w-3 h-3 text-[#D4AF37]" />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleResetPin(acc)}
                                  className="px-2.5 py-1 rounded bg-[#152822] hover:bg-[#1e3830] text-[#D4AF37] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <KeyRound className="w-3 h-3" />
                                  Reset PIN
                                </button>
                                <button
                                  type="button"
                                  disabled={isSelf && acc.is_active}
                                  onClick={() => handleToggleActive(acc)}
                                  className={`px-2.5 py-1 rounded font-semibold disabled:opacity-40 cursor-pointer ${
                                    acc.is_active
                                      ? "bg-red-950/70 text-red-200 border border-red-800/40"
                                      : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                                  }`}
                                >
                                  {acc.is_active ? "Disable" : "Enable"}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Edit Category Name Modal (Admin Only) */}
      {isAdmin && renamingCategory && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleRenameCategory}
            className="bg-[#111615] border border-[#D4AF37]/40 rounded-2xl p-6 max-w-sm w-full space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-base">Edit Category Name</h3>
              <button
                type="button"
                onClick={() => setRenamingCategory(null)}
                className="p-1 rounded-lg bg-[#152822] text-[#9FB3AC] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#9FB3AC]">
              Rename <span className="text-[#D4AF37] font-bold">{renamingCategory.oldName}</span>{" "}
              across all products in this category.
            </p>

            <div>
              <label className="block text-xs text-[#9FB3AC] mb-1">New Category Name</label>
              <input
                type="text"
                required
                value={renamingCategory.newName}
                onChange={(e) =>
                  setRenamingCategory({ ...renamingCategory, newName: e.target.value })
                }
                placeholder="e.g., FRESH MOJITO"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/40 text-xs text-[#F7F3EB]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setRenamingCategory(null)}
                className="px-4 py-2 rounded-xl bg-[#152822] text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={renamingLoading}
                className="px-4 py-2 rounded-xl bg-[#D4AF37] text-[#0B1F19] text-xs font-extrabold disabled:opacity-50 cursor-pointer"
              >
                {renamingLoading ? "Renaming..." : "Save Category Name"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Category Modal (Admin Only) */}
      {isAdmin && deletingCategory && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleDeleteCategory}
            className="bg-[#111615] border border-red-500/40 rounded-2xl p-6 max-w-sm w-full space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-base text-red-200">Delete Category</h3>
              <button
                type="button"
                onClick={() => setDeletingCategory(null)}
                className="p-1 rounded-lg bg-[#152822] text-[#9FB3AC] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#9FB3AC]">
              Category <span className="text-[#D4AF37] font-bold">{deletingCategory.name}</span>{" "}
              currently has <span className="text-white font-bold">{deletingCategory.count}</span>{" "}
              product(s).
            </p>

            {deletingCategory.count > 0 && (
              <div className="space-y-2.5 text-xs">
                {availableCategories.filter((c) => c !== deletingCategory.name).length > 0 && (
                  <label className="flex items-start gap-2 p-2.5 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 cursor-pointer">
                    <input
                      type="radio"
                      name="deleteCatMode"
                      checked={deletingCategory.mode === "MOVE"}
                      onChange={() =>
                        setDeletingCategory({ ...deletingCategory, mode: "MOVE" })
                      }
                      className="mt-0.5"
                    />
                    <div className="flex-1 space-y-1.5">
                      <span className="font-bold text-[#F7F3EB]">Move products to another category</span>
                      {deletingCategory.mode === "MOVE" && (
                        <select
                          value={deletingCategory.reassignTo}
                          onChange={(e) =>
                            setDeletingCategory({
                              ...deletingCategory,
                              reassignTo: e.target.value,
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg bg-[#111615] border border-[#D4AF37]/30 text-xs text-[#F7F3EB]"
                        >
                          {availableCategories
                            .filter((c) => c !== deletingCategory.name)
                            .map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                        </select>
                      )}
                    </div>
                  </label>
                )}

                <label className="flex items-start gap-2 p-2.5 rounded-xl bg-red-950/30 border border-red-500/30 cursor-pointer">
                  <input
                    type="radio"
                    name="deleteCatMode"
                    checked={deletingCategory.mode === "DELETE"}
                    onChange={() =>
                      setDeletingCategory({ ...deletingCategory, mode: "DELETE" })
                    }
                    className="mt-0.5"
                  />
                  <div>
                    <span className="font-bold text-red-200">Delete category and all its products</span>
                    <div className="text-[11px] text-[#9FB3AC]">
                      Items linked to past orders will be safely archived.
                    </div>
                  </div>
                </label>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeletingCategory(null)}
                className="px-4 py-2 rounded-xl bg-[#152822] text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={deletingCategoryLoading}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold disabled:opacity-50 cursor-pointer"
              >
                {deletingCategoryLoading ? "Processing..." : "Confirm Delete"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Expense Modal (Admin Only) */}
      {isAdmin && editingExpense && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleUpdateExpense}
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

      {/* Edit Ledger Order Modal (Admin Only) */}
      {isAdmin && editingOrder && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleUpdateOrder}
            className="bg-[#111615] border border-[#D4AF37]/40 rounded-2xl p-6 max-w-md w-full space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-base">Edit Order #{editingOrder.bill_number}</h3>
              <button
                type="button"
                onClick={() => setEditingOrder(null)}
                className="p-1 rounded-lg bg-[#152822] text-[#9FB3AC] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#9FB3AC] mb-1">Payment Mode</label>
                <select
                  value={editingOrder.payment_mode}
                  onChange={(e) =>
                    setEditingOrder({ ...editingOrder, payment_mode: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
                >
                  <option value="CASH">CASH</option>
                  <option value="ONLINE">ONLINE</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#9FB3AC] mb-1">Status</label>
                <select
                  value={editingOrder.status}
                  onChange={(e) => setEditingOrder({ ...editingOrder, status: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
                >
                  <option value="COMPLETED">COMPLETED</option>
                  <option value="VOID_PENDING">VOID_PENDING</option>
                  <option value="VOIDED">VOIDED</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs text-[#9FB3AC] mb-1">Total Amount (₹)</label>
              <input
                type="number"
                required
                value={editingOrder.total_amount}
                onChange={(e) =>
                  setEditingOrder({ ...editingOrder, total_amount: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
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

      {/* Edit Void Modal (Admin Only) */}
      {isAdmin && editingVoid && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleUpdateVoid}
            className="bg-[#111615] border border-[#D4AF37]/40 rounded-2xl p-6 max-w-md w-full space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-base">Edit Void Request #{editingVoid.id}</h3>
              <button
                type="button"
                onClick={() => setEditingVoid(null)}
                className="p-1 rounded-lg bg-[#152822] text-[#9FB3AC] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs text-[#9FB3AC] mb-1">Status</label>
              <select
                value={editingVoid.status}
                onChange={(e) => setEditingVoid({ ...editingVoid, status: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
              >
                <option value="PENDING">PENDING</option>
                <option value="APPROVED">APPROVED</option>
                <option value="REJECTED">REJECTED</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#9FB3AC] mb-1">Reason / Notes</label>
              <textarea
                rows={3}
                required
                value={editingVoid.reason}
                onChange={(e) => setEditingVoid({ ...editingVoid, reason: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingVoid(null)}
                className="px-4 py-2 rounded-xl bg-[#152822] text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#D4AF37] text-[#0B1F19] text-xs font-extrabold cursor-pointer"
              >
                Save Void
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Menu Item / Batch Stock Modal */}
      {editingMenu && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleUpdateMenuItem}
            className="bg-[#111615] border border-[#D4AF37]/40 rounded-2xl p-6 max-w-md w-full space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-base">Edit Menu Item &amp; Batch Stock</h3>
              <button
                type="button"
                onClick={() => setEditingMenu(null)}
                className="p-1 rounded-lg bg-[#152822] text-[#9FB3AC] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs text-[#9FB3AC] mb-1">Product Image</label>
              <label className="flex flex-col items-center justify-center w-full h-24 rounded-xl bg-[#0B1F19] border border-dashed border-[#D4AF37]/40 cursor-pointer overflow-hidden">
                {editMenuImagePreview ? (
                  <img
                    src={editMenuImagePreview}
                    alt="Edit preview"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-xs text-[#9FB3AC]">Click to choose image</span>
                )}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setEditMenuImageFile(f);
                      setEditMenuImagePreview(URL.createObjectURL(f));
                    }
                  }}
                  className="hidden"
                />
              </label>
            </div>

            <div>
              <label className="block text-xs text-[#9FB3AC] mb-1">Item Name</label>
              <input
                type="text"
                required
                value={editingMenu.name}
                onChange={(e) => setEditingMenu({ ...editingMenu, name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#9FB3AC] mb-1">Category</label>
                <select
                  value={editingMenu.category}
                  onChange={(e) => setEditingMenu({ ...editingMenu, category: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
                >
                  {availableCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                  <option value="__CUSTOM__">+ Custom Category...</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#9FB3AC] mb-1">Selling Price (₹)</label>
                <input
                  type="number"
                  required
                  value={editingMenu.price}
                  onChange={(e) => setEditingMenu({ ...editingMenu, price: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
                />
              </div>
            </div>

            {editingMenu.category === "__CUSTOM__" && (
              <div>
                <label className="block text-xs text-[#D4AF37] mb-1">Custom Category Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g., BROWNIE, MOJITO"
                  value={editingMenu.customCategory}
                  onChange={(e) =>
                    setEditingMenu({ ...editingMenu, customCategory: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/50 text-xs text-[#F7F3EB]"
                />
              </div>
            )}

            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={editingMenu.track_batch_stock}
                onChange={(e) =>
                  setEditingMenu({ ...editingMenu, track_batch_stock: e.target.checked })
                }
              />
              <span>Track Baked Batch Stock</span>
            </label>

            {editingMenu.track_batch_stock && (
              <div>
                <label className="block text-xs text-[#9FB3AC] mb-1">Batch Stock Left</label>
                <input
                  type="number"
                  value={editingMenu.current_stock}
                  onChange={(e) =>
                    setEditingMenu({ ...editingMenu, current_stock: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingMenu(null)}
                className="px-4 py-2 rounded-xl bg-[#152822] text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={updatingMenu}
                className="px-4 py-2 rounded-xl bg-[#D4AF37] text-[#0B1F19] text-xs font-extrabold cursor-pointer"
              >
                {updatingMenu ? "Saving..." : "Update Item"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Account Modal */}
      {editingAccount && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEditAccount}
            className="bg-[#111615] border border-[#D4AF37]/40 rounded-2xl p-6 max-w-md w-full space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-base">
                Edit {editingAccount.role === "ADMIN" ? "Admin" : "Staff"} Account
              </h3>
              <button
                type="button"
                onClick={() => setEditingAccount(null)}
                className="p-1 rounded-lg bg-[#152822] text-[#9FB3AC] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs text-[#9FB3AC] mb-1">Role</label>
              <select
                value={editingAccount.role}
                onChange={(e) => setEditingAccount({ ...editingAccount, role: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
              >
                <option value="USER">Counter Staff (USER)</option>
                <option value="ADMIN">Admin (ADMIN)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-[#9FB3AC] mb-1">Username</label>
              <input
                type="text"
                required
                value={editingAccount.username}
                onChange={(e) => setEditingAccount({ ...editingAccount, username: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
              />
            </div>

            <div>
              <label className="block text-xs text-[#9FB3AC] mb-1">Full Name</label>
              <input
                type="text"
                value={editingAccount.full_name || ""}
                onChange={(e) =>
                  setEditingAccount({ ...editingAccount, full_name: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#9FB3AC] mb-1">Counter PIN</label>
                <input
                  type="text"
                  value={editingAccount.counter_pin || ""}
                  onChange={(e) =>
                    setEditingAccount({ ...editingAccount, counter_pin: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9FB3AC] mb-1">New Password (Optional)</label>
                <input
                  type="password"
                  placeholder="Leave blank to keep"
                  value={editingAccount.password || ""}
                  onChange={(e) => setEditingAccount({ ...editingAccount, password: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingAccount(null)}
                className="px-4 py-2 rounded-xl bg-[#152822] text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#D4AF37] text-[#0B1F19] text-xs font-extrabold cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      <RightCalculator isOpen={calcOpen} setIsOpen={setCalcOpen} />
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