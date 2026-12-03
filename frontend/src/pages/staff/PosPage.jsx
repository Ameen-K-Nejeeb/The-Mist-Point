import { useEffect, useMemo, useState } from "react";
import { Printer, Search } from "lucide-react";
import api from "../../api";
import ReceiptModal from "../../components/ReceiptModal.jsx";
import { resolveMenuImage } from "../../utils/helpers";

export default function PosPage({ blePrinter, onBlePrint }) {
  const [menuItems, setMenuItems] = useState([]);
  const [activeCategory, setActiveCategory] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [ticketNumber, setTicketNumber] = useState(1049);
  const [cart, setCart] = useState([]);
  const [kitchenNote, setKitchenNote] = useState("");
  const [openingFloat, setOpeningFloat] = useState("2000");
  const [cashTendered, setCashTendered] = useState("500");
  const [receiptModal, setReceiptModal] = useState({ order: null, type: "BILL" });

  const loadMenu = async () => {
    const res = await api.get("/menu/");
    setMenuItems(
      (res.data || []).map((m) => ({
        ...m,
        category: (m.category || "BAKERY").toUpperCase(),
        price: Number(m.price),
        imageUrl: resolveMenuImage(m),
      }))
    );
  };

  useEffect(() => {
    loadMenu().catch(() => {});
  }, []);

  const categories = useMemo(() => {
    const set = new Set();
    menuItems.forEach((m) => m.category && set.add(m.category));
    return Array.from(set);
  }, [menuItems]);

  const filteredMenu = useMemo(() => {
    return menuItems.filter((item) => {
      const matchesCat = activeCategory === "ALL" || item.category === activeCategory;
      const matchesQuery =
        !searchQuery.trim() || item.name.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesCat && matchesQuery;
    });
  }, [menuItems, activeCategory, searchQuery]);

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

  const subtotal = cart.reduce((acc, i) => acc + i.unit_price * i.quantity, 0);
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
      await loadMenu();
    } catch (err) {
      window.alert(err?.response?.data?.error || "Order settlement failed.");
    }
  };

  return (
    <>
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
            <span>{menuItems.length}</span>
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold cursor-pointer ${
                activeCategory === cat
                  ? "bg-[#D4AF37] text-[#0B1F19]"
                  : "text-[#F7F3EB] hover:bg-[#152822]"
              }`}
            >
              <span className="truncate">{cat}</span>
              <span>{menuItems.filter((i) => i.category === cat).length}</span>
            </button>
          ))}
        </div>

        <div className="lg:col-span-6 space-y-4">
          <div className="flex items-center gap-2 bg-[#111615] border border-[#D4AF37]/25 rounded-2xl p-3">
            <Search className="w-4 h-4 text-[#9FB3AC] ml-1" />
            <input
              type="text"
              placeholder="Search juices, shakes, or bakery items..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full px-2 py-1.5 rounded-xl bg-[#0B1F19] border border-[#D4AF37]/20 text-xs text-[#F7F3EB]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
            {filteredMenu.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => addItemToCart(item)}
                className="text-left bg-[#111615] hover:bg-[#152822] border border-[#D4AF37]/25 rounded-2xl overflow-hidden flex flex-col justify-between cursor-pointer group"
              >
                <div className="w-full h-32 bg-[#0B1F19] border-b border-[#D4AF37]/15 relative overflow-hidden flex items-center justify-center">
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition"
                    />
                  ) : (
                    <span className="text-[11px] uppercase text-[#9FB3AC]/70 font-semibold">
                      {item.category}
                    </span>
                  )}
                  {item.track_batch_stock && (
                    <span className="absolute top-2 right-2 text-[10px] px-2 py-0.5 rounded-md bg-[#0B1F19]/90 text-emerald-300 border border-emerald-500/30 font-bold">
                      {item.current_stock} left
                    </span>
                  )}
                </div>
                <div className="p-3.5">
                  <span className="text-[10px] uppercase text-[#9FB3AC]">{item.category}</span>
                  <div className="font-bold text-sm mt-0.5 line-clamp-1">{item.name}</div>
                  <div className="flex items-center justify-between mt-3 pt-2 border-t border-[#D4AF37]/10">
                    <span className="text-[#D4AF37] font-extrabold text-sm">₹{item.price}</span>
                    <span className="text-[11px] px-2.5 py-1 rounded-lg bg-[#152822] font-semibold">
                      + Add
                    </span>
                  </div>
                </div>
              </button>
            ))}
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