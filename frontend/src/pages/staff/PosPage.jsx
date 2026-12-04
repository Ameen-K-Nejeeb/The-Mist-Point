import { useEffect, useMemo, useState } from "react";
import { Printer, Search } from "lucide-react";
import api from "../../api";
import ReceiptModal from "../../components/ReceiptModal.jsx";
import { resolveMenuImage } from "../../utils/helpers";

const FLOAT_STORAGE_KEY = "pjb_opening_float";
const DRAFT_STORAGE_KEY = "pjb_live_order_draft_v1";

function readSavedDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export default function PosPage({ blePrinter, onBlePrint }) {
  const initialDraft = useMemo(() => readSavedDraft(), []);

  const [menuItems, setMenuItems] = useState([]);
  const [activeCategory, setActiveCategory] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [ticketNumber, setTicketNumber] = useState(() => {
    const saved = Number(initialDraft?.ticketNumber);
    return Number.isFinite(saved) && saved > 0 ? saved : 1049;
  });
  const [cart, setCart] = useState(() =>
    Array.isArray(initialDraft?.cart) ? initialDraft.cart : []
  );
  const [kitchenNote, setKitchenNote] = useState(() =>
    typeof initialDraft?.kitchenNote === "string" ? initialDraft.kitchenNote : ""
  );
  const [openingFloat, setOpeningFloat] = useState(() => {
    return localStorage.getItem(FLOAT_STORAGE_KEY) || "2000";
  });
  const [cashTendered, setCashTendered] = useState(() =>
    typeof initialDraft?.cashTendered === "string" ? initialDraft.cashTendered : "500"
  );
  const [receiptModal, setReceiptModal] = useState({ order: null, type: "BILL" });

  const loadMenu = async () => {
    const res = await api.get("/menu/");
    setMenuItems(
      (res.data || []).map((m) => ({
        ...m,
        category: (m.category || "BAKERY").toUpperCase(),
        price: Number(m.price),
        current_stock: Number(m.current_stock ?? 0),
        imageUrl: resolveMenuImage(m),
      }))
    );
  };

  const syncActiveShiftFloat = async () => {
    try {
      const res = await api.get("/shifts/");
      const shiftsList = Array.isArray(res.data) ? res.data : res.data?.results || [];
      const openShift = shiftsList.find((s) => s.is_open);
      if (openShift && openShift.opening_cash !== undefined && openShift.opening_cash !== null) {
        const val = String(Number(openShift.opening_cash));
        setOpeningFloat(val);
        localStorage.setItem(FLOAT_STORAGE_KEY, val);
      }
    } catch {
      // Keep localStorage / default float if shifts endpoint isn't reachable
    }
  };

  useEffect(() => {
    loadMenu().catch(() => {});
    syncActiveShiftFloat();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          cart,
          kitchenNote,
          cashTendered,
          ticketNumber,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [cart, kitchenNote, cashTendered, ticketNumber]);

  const handleFloatChange = (e) => {
    const val = e.target.value;
    setOpeningFloat(val);
    localStorage.setItem(FLOAT_STORAGE_KEY, val || "0");
  };

  const categories = useMemo(() => {
    const set = new Set();
    menuItems.forEach((m) => m.category && set.add(m.category));
    return Array.from(set);
  }, [menuItems]);

  const cartQtyById = useMemo(() => {
    const map = new Map();
    cart.forEach((c) => map.set(c.menu_item_id, c.quantity));
    return map;
  }, [cart]);

  const filteredMenu = useMemo(() => {
    return menuItems.filter((item) => {
      const matchesCat = activeCategory === "ALL" || item.category === activeCategory;
      const matchesQuery =
        !searchQuery.trim() || item.name.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCat && matchesQuery;
    });
  }, [menuItems, activeCategory, searchQuery]);

  const isOutOfStock = (item) =>
    Boolean(item.track_batch_stock) && Number(item.current_stock ?? 0) <= 0;

  const addItemToCart = (item) => {
    if (isOutOfStock(item)) {
      window.alert(`${item.name} is sold out.`);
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
          unit_price: item.price,
          imageUrl: item.imageUrl,
          quantity: 1,
        },
      ];
    });
  };

  const changeQty = (id, delta) => {
    setCart((prev) =>
      prev
        .map((c) => (c.menu_item_id === id ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0)
    );
  };

  const clearLiveOrder = () => {
    setCart([]);
    setKitchenNote("");
    try {
      localStorage.setItem(
        DRAFT_STORAGE_KEY,
        JSON.stringify({
          cart: [],
          kitchenNote: "",
          cashTendered,
          ticketNumber,
        })
      );
    } catch {
      // Ignore storage errors
    }
  };

  const totalItemsCount = cart.reduce((sum, i) => sum + i.quantity, 0);
  const subtotal = cart.reduce((acc, i) => acc + i.unit_price * i.quantity, 0);
  const tenderedNum = Number(cashTendered || 0);
  const changeDue = Math.max(0, tenderedNum - subtotal);

  const settleTicket = async (mode) => {
    if (cart.length === 0) return;
    const safeFloat =
      openingFloat === "" || Number.isNaN(Number(openingFloat))
        ? "0"
        : String(Number(openingFloat));

    try {
      try {
        const shiftRes = await api.post("/shifts/open_shift/", {
          opening_cash: safeFloat,
        });
        if (shiftRes?.data?.opening_cash !== undefined) {
          const syncedVal = String(Number(shiftRes.data.opening_cash));
          setOpeningFloat(syncedVal);
          localStorage.setItem(FLOAT_STORAGE_KEY, syncedVal);
        }
      } catch (shiftErr) {
        if (shiftErr?.response?.status === 405) {
          const shiftsRes = await api.get("/shifts/");
          const list = Array.isArray(shiftsRes.data)
            ? shiftsRes.data
            : shiftsRes.data?.results || [];
          const hasOpenShift = list.some((s) => s.is_open);
          if (!hasOpenShift) {
            throw shiftErr;
          }
        } else {
          throw shiftErr;
        }
      }

      const res = await api.post("/orders/", {
        payment_mode: mode,
        cash_tendered:
          mode === "CASH"
            ? Number(Math.max(tenderedNum, subtotal).toFixed(2))
            : Number(subtotal.toFixed(2)),
        note: kitchenNote.trim(),
        items: cart.map((c) => ({
          menu_item_id: c.menu_item_id,
          quantity: Number(c.quantity),
        })),
      });

      const nextTicket = ticketNumber + 1;
      setTicketNumber(nextTicket);
      setCart([]);
      setKitchenNote("");
      try {
        localStorage.setItem(
          DRAFT_STORAGE_KEY,
          JSON.stringify({
            cart: [],
            kitchenNote: "",
            cashTendered,
            ticketNumber: nextTicket,
          })
        );
      } catch {
        // Ignore storage errors
      }
      setReceiptModal({ order: res.data, type: "BILL" });
      await loadMenu();
    } catch (err) {
      const data = err?.response?.data;
      const message =
        data?.error ||
        data?.detail ||
        (typeof data === "string" ? data : null) ||
        err?.message ||
        "Order settlement failed.";
      window.alert(message);
    }
  };

  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-5 items-start">
        {/* Categories: horizontal pill bar on phones, sidebar on desktop */}
        <div className="lg:col-span-2 bg-[#111615] border border-[#D4AF37]/25 rounded-2xl p-2 sm:p-3 h-fit">
          <div className="hidden lg:block text-[10px] uppercase tracking-widest text-[#9FB3AC] font-bold px-2 py-1">
            CATEGORIES
          </div>
          <div className="flex lg:flex-col gap-1.5 overflow-x-auto pb-1 lg:pb-0">
            <button
              type="button"
              onClick={() => setActiveCategory("ALL")}
              className={`shrink-0 lg:w-full flex items-center justify-between gap-2 px-3 py-2 lg:py-2.5 rounded-xl text-[11px] sm:text-xs font-bold cursor-pointer ${
                activeCategory === "ALL"
                  ? "bg-[#D4AF37] text-[#0B1F19]"
                  : "bg-[#0B1F19] lg:bg-transparent text-[#F7F3EB] hover:bg-[#152822]"
              }`}
            >
              <span>All Items</span>
              <span>{menuItems.length}</span>
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`shrink-0 lg:w-full flex items-center justify-between gap-2 px-3 py-2 lg:py-2.5 rounded-xl text-[11px] sm:text-xs font-bold cursor-pointer ${
                  activeCategory === cat
                    ? "bg-[#D4AF37] text-[#0B1F19]"
                    : "bg-[#0B1F19] lg:bg-transparent text-[#F7F3EB] hover:bg-[#152822]"
                }`}
              >
                <span className="truncate">{cat}</span>
                <span>{menuItems.filter((i) => i.category === cat).length}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Menu Grid */}
        <div className="lg:col-span-6 space-y-3 sm:space-y-4">
          <div className="flex items-center gap-2 bg-[#111615] border border-[#D4AF37]/25 rounded-2xl p-2.5 sm:p-3">
            <Search className="w-4 h-4 text-[#9FB3AC] ml-1 shrink-0" />
            <input
              type="text"
              placeholder="Search juices, shakes, or bakery items..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full px-2 py-1.5 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/20 text-xs text-[#F7F3EB]"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-3.5">
            {filteredMenu.map((item) => {
              const soldOut = isOutOfStock(item);
              const qtyInCart = cartQtyById.get(item.id) || 0;

              return (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={soldOut ? -1 : 0}
                  aria-disabled={soldOut}
                  onClick={() => {
                    if (!soldOut) addItemToCart(item);
                  }}
                  onKeyDown={(e) => {
                    if (!soldOut && (e.key === "Enter" || e.key === " ")) {
                      e.preventDefault();
                      addItemToCart(item);
                    }
                  }}
                  className={`text-left rounded-2xl overflow-hidden flex flex-col justify-between transition select-none ${
                    soldOut
                      ? "bg-red-950/35 border border-red-500/45 opacity-55 saturate-50 cursor-not-allowed"
                      : qtyInCart > 0
                      ? "bg-[#14241f] border border-[#D4AF37]/60 cursor-pointer group"
                      : "bg-[#111615] hover:bg-[#152822] border border-[#D4AF37]/25 cursor-pointer group"
                  }`}
                >
                  <div className="w-full h-24 sm:h-32 bg-[#0B1F19] border-b border-[#D4AF37]/15 relative overflow-hidden flex items-center justify-center">
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        className={`w-full h-full object-cover transition ${
                          soldOut ? "grayscale blur-[1px]" : "group-hover:scale-105"
                        }`}
                      />
                    ) : (
                      <span className="text-[10px] sm:text-[11px] uppercase text-[#9FB3AC]/70 font-semibold">
                        {item.category}
                      </span>
                    )}

                    {soldOut ? (
                      <span className="absolute top-1.5 right-1.5 text-[9px] sm:text-[10px] px-1.5 sm:px-2 py-0.5 rounded-md bg-red-600/95 text-white border border-red-300/40 font-extrabold tracking-wide">
                        SOLD OUT
                      </span>
                    ) : (
                      item.track_batch_stock && (
                        <span className="absolute top-1.5 right-1.5 text-[9px] sm:text-[10px] px-1.5 sm:px-2 py-0.5 rounded-md bg-[#0B1F19]/90 text-emerald-300 border border-emerald-500/30 font-bold">
                          {item.current_stock} left
                        </span>
                      )
                    )}
                  </div>

                  <div className="p-2.5 sm:p-3.5">
                    <span
                      className={`text-[9px] sm:text-[10px] uppercase ${
                        soldOut ? "text-red-300/80" : "text-[#9FB3AC]"
                      }`}
                    >
                      {item.category}
                    </span>
                    <div
                      className={`font-bold text-xs sm:text-sm mt-0.5 line-clamp-1 ${
                        soldOut ? "text-red-200 line-through decoration-red-400/70" : ""
                      }`}
                    >
                      {item.name}
                    </div>
                    <div className="flex items-center justify-between gap-1 mt-2 sm:mt-3 pt-2 border-t border-[#D4AF37]/10">
                      <span
                        className={`font-extrabold text-xs sm:text-sm ${
                          soldOut ? "text-red-300" : "text-[#D4AF37]"
                        }`}
                      >
                        ₹{item.price}
                      </span>

                      {soldOut ? (
                        <span className="text-[10px] px-2 py-1 rounded-lg bg-red-950/90 text-red-300 border border-red-500/40 font-extrabold">
                          Sold Out
                        </span>
                      ) : qtyInCart > 0 ? (
                        <div
                          className="flex items-center gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => changeQty(item.id, -1)}
                            className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-[#0B1F19] hover:bg-[#1e3830] border border-[#D4AF37]/40 text-[#F7F3EB] font-extrabold text-xs flex items-center justify-center cursor-pointer"
                            aria-label={`Reduce ${item.name}`}
                          >
                            -
                          </button>
                          <span className="min-w-[1.25rem] text-center font-extrabold text-xs text-[#D4AF37]">
                            {qtyInCart}
                          </span>
                          <button
                            type="button"
                            onClick={() => addItemToCart(item)}
                            className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-[#D4AF37] text-[#0B1F19] font-extrabold text-xs flex items-center justify-center cursor-pointer"
                            aria-label={`Add ${item.name}`}
                          >
                            +
                          </button>
                        </div>
                      ) : (
                        <span className="text-[10px] sm:text-[11px] px-2.5 py-1 rounded-lg bg-[#152822] font-semibold">
                          + Add
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Live Order Settlement Panel — expands naturally with ordered items */}
        <div className="lg:col-span-4 bg-[#111615] border border-[#D4AF37]/35 rounded-2xl p-4 sm:p-5 flex flex-col justify-between space-y-3.5 sm:space-y-4">
          <div>
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#D4AF37]/20">
              <div className="min-w-0">
                <div className="text-[10px] uppercase tracking-widest text-[#D4AF37] font-bold">
                  Live Order Settlement ({totalItemsCount})
                </div>
                <h2 className="font-extrabold text-sm sm:text-base truncate">
                  Ticket #PJB-{ticketNumber}
                </h2>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={cart.length === 0 && !kitchenNote.trim()}
                  onClick={clearLiveOrder}
                  className="px-2.5 py-1 rounded-lg bg-[#281919] hover:bg-[#382121] border border-red-500/35 text-red-300 text-xs font-extrabold disabled:opacity-35 cursor-pointer"
                >
                  Clear
                </button>
                <label className="text-xs text-[#9FB3AC] flex items-center gap-1">
                  Float ₹
                  <input
                    type="number"
                    value={openingFloat}
                    onChange={handleFloatChange}
                    className="w-20 px-2 py-1 rounded bg-[#0B1F19] border border-[#D4AF37]/25 text-xs text-[#F7F3EB]"
                  />
                </label>
              </div>
            </div>

            <div className="mt-3 space-y-2">
              {cart.length === 0 ? (
                <div className="text-center py-6 sm:py-8 text-xs text-[#9FB3AC]">
                  Tap items to add to ticket
                </div>
              ) : (
                cart.map((c) => (
                  <div
                    key={c.menu_item_id}
                    className="flex items-center justify-between bg-[#0B1F19] border border-[#D4AF37]/15 rounded-xl px-3 py-2 text-xs"
                  >
                    <span className="font-bold truncate pr-2">{c.name}</span>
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
            <div className="flex justify-between text-sm sm:text-base font-extrabold">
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
              disabled={cart.length === 0}
              onClick={() =>
                setReceiptModal({
                  order: {
                    bill_number: `KOT-${ticketNumber}`,
                    payment_mode: "KOT",
                    note: kitchenNote,
                    items: cart,
                  },
                  type: "KOT",
                })
              }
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

      <ReceiptModal
        order={receiptModal.order}
        type={receiptModal.type}
        blePrinter={blePrinter}
        onBlePrint={onBlePrint}
        onClose={() => setReceiptModal({ order: null, type: "BILL" })}
      />
    </>
  );
}