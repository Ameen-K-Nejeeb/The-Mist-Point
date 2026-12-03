import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, NavLink, Route, Routes } from "react-router-dom";
import { LogOut } from "lucide-react";
import api from "./api";
import { connectBle58mmPrinter, writeEscPosText } from "./utils/thermalPrinter";
import RightCalculator from "./components/RightCalculator.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import ProfitLossPage from "./pages/admin/ProfitLossPage.jsx";
import ExpensesPage from "./pages/admin/ExpensesPage.jsx";
import MenuPage from "./pages/admin/MenuPage.jsx";
import LedgerPage from "./pages/admin/LedgerPage.jsx";
import VoidsPage from "./pages/admin/VoidsPage.jsx";
import StaffPage from "./pages/admin/StaffPage.jsx";
import ShiftAuditPage from "./pages/admin/ShiftAuditPage.jsx";
import PosPage from "./pages/staff/PosPage.jsx";
import KotPage from "./pages/staff/KotPage.jsx";
import ShiftVoidPage from "./pages/staff/ShiftVoidPage.jsx";
import SettingsPage from "./pages/staff/SettingsPage.jsx";

export default function App() {
  const [currentUser, setCurrentUser] = useState(null);
  const [authNotice, setAuthNotice] = useState("");
  const [bootstrapping, setBootstrapping] = useState(true);
  const [calcOpen, setCalcOpen] = useState(false);

  // Global 58mm BLE Printer State (persists across all staff routes)
  const [blePrinter, setBlePrinter] = useState(null);
  const [printerStatus, setPrinterStatus] = useState("Virtual 58mm Ready");

  const loadUser = async () => {
    const res = await api.get("/me/");
    setCurrentUser(res.data);
  };

  useEffect(() => {
    const onExpired = () => {
      setCurrentUser(null);
      setAuthNotice("Session expired. Please sign in again.");
    };
    window.addEventListener("pjb:auth-expired", onExpired);

    if (localStorage.getItem("pjb_access_token")) {
      loadUser()
        .catch(() => {
          localStorage.removeItem("pjb_access_token");
          localStorage.removeItem("pjb_refresh_token");
          setCurrentUser(null);
        })
        .finally(() => setBootstrapping(false));
    } else {
      setBootstrapping(false);
    }

    return () => window.removeEventListener("pjb:auth-expired", onExpired);
  }, []);

  const handleLogout = () => {
    localStorage.removeItem("pjb_access_token");
    localStorage.removeItem("pjb_refresh_token");
    setCurrentUser(null);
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

  if (bootstrapping) {
    return (
      <div className="min-h-screen bg-[#0B1F19] text-[#D4AF37] flex items-center justify-center text-sm font-bold">
        Loading Parunthumpara POS...
      </div>
    );
  }

  if (!currentUser) {
    return (
      <>
        <LoginPage onLoginSuccess={loadUser} initialError={authNotice} />
        <RightCalculator isOpen={calcOpen} setIsOpen={setCalcOpen} />
      </>
    );
  }

  const isAdmin = currentUser.role === "ADMIN";
  const navItems = isAdmin
    ? [
        { to: "/admin/pnl", label: "P&L Overview" },
        { to: "/admin/expenses", label: "Expenses" },
        { to: "/admin/menu", label: "Menu & Batches" },
        { to: "/admin/ledger", label: "Payment Ledger" },
        { to: "/admin/shifts", label: "Shift Audits" },
        { to: "/admin/voids", label: "Voids" },
        { to: "/admin/staff", label: "Staff & Users" },
      ]
    : [
        { to: "/staff/pos", label: "Counter POS" },
        { to: "/staff/kot", label: "KOT & Receipt" },
        { to: "/staff/shift", label: "Shift & Void" },
        { to: "/staff/settings", label: "Settings" },
      ];

  return (
    <BrowserRouter>
      <div className="min-h-screen bg-[#0B1F19] text-[#F7F3EB] flex flex-col">
        <header className="bg-[#111615] border-b border-[#D4AF37]/30 px-4 lg:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-base lg:text-lg">
                Parunthumpara Juice &amp; Bake
              </span>
              <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#152822] text-[#D4AF37] border border-[#D4AF37]/40 font-bold">
                {isAdmin ? "ADMIN" : "USER (STAFF)"}
              </span>
              {!isAdmin && (
                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold">
                  {printerStatus}
                </span>
              )}
            </div>
            <div className="text-xs text-[#9FB3AC]">
              Signed in as {currentUser.full_name || currentUser.username} ({currentUser.username})
            </div>
          </div>

          <nav className="flex items-center gap-1.5 flex-wrap">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                    isActive
                      ? "bg-[#D4AF37] text-[#0B1F19]"
                      : "bg-[#152822] text-[#F7F3EB] hover:bg-[#1e3830]"
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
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

        <main className="flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto">
          <Routes>
            {isAdmin ? (
              <>
                <Route path="/admin/pnl" element={<ProfitLossPage />} />
                <Route path="/admin/expenses" element={<ExpensesPage />} />
                <Route path="/admin/menu" element={<MenuPage />} />
                <Route path="/admin/ledger" element={<LedgerPage />} />
                <Route path="/admin/shifts" element={<ShiftAuditPage />} />
                <Route path="/admin/voids" element={<VoidsPage />} />
                <Route path="/admin/staff" element={<StaffPage currentUser={currentUser} />} />
                <Route path="*" element={<Navigate to="/admin/pnl" replace />} />
              </>
            ) : (
              <>
                <Route
                  path="/staff/pos"
                  element={<PosPage blePrinter={blePrinter} onBlePrint={handleBlePrint} />}
                />
                <Route
                  path="/staff/kot"
                  element={<KotPage blePrinter={blePrinter} onBlePrint={handleBlePrint} />}
                />
                <Route path="/staff/shift" element={<ShiftVoidPage />} />
                <Route
                  path="/staff/settings"
                  element={
                    <SettingsPage
                      printerStatus={printerStatus}
                      onPairPrinter={handlePairBlePrinter}
                    />
                  }
                />
                <Route path="*" element={<Navigate to="/staff/pos" replace />} />
              </>
            )}
          </Routes>
        </main>

        <RightCalculator isOpen={calcOpen} setIsOpen={setCalcOpen} />
      </div>
    </BrowserRouter>
  );
}