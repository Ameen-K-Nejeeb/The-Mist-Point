import { useState } from "react";
import { Calculator, ChevronRight } from "lucide-react";

export default function RightCalculator({ isOpen, setIsOpen }) {
  const [display, setDisplay] = useState("0");

  const pressKey = (key) => {
    if (key === "C") {
      setDisplay("0");
      return;
    }
    if (key === "⌫") {
      setDisplay((prev) => (prev.length > 1 ? prev.slice(0, -1) : "0"));
      return;
    }
    if (key === "=") {
      try {
        const expr = display.replace(/×/g, "*").replace(/÷/g, "/").replace(/[^0-9+\-*/.]/g, "");
        if (!expr) return;
        const val = Function(`"use strict"; return (${expr})`)();
        if (!Number.isFinite(val)) {
          setDisplay("Error");
          return;
        }
        setDisplay(String(Number(val.toFixed(2))));
      } catch {
        setDisplay("Error");
      }
      return;
    }

    setDisplay((prev) => {
      if (prev === "Error") return key;
      if (prev === "0" && /[0-9.]/.test(key)) return key;
      return `${prev}${key}`;
    });
  };

  const buttons = [
    "C", "÷", "×", "⌫",
    "7", "8", "9", "-",
    "4", "5", "6", "+",
    "1", "2", "3", "=",
  ];

  return (
    <aside className="fixed right-0 top-1/2 -translate-y-1/2 z-40 flex items-center select-none">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="bg-[#D4AF37] text-[#0B1F19] font-bold px-2.5 py-3.5 rounded-l-xl shadow-xl text-xs flex items-center gap-1.5 hover:brightness-110 cursor-pointer border border-[#F3D97B]/50"
      >
        {isOpen ? (
          <>
            <span>Hide Calculator</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </>
        ) : (
          <>
            <Calculator className="w-3.5 h-3.5" />
            <span>Calc</span>
          </>
        )}
      </button>

      {isOpen && (
        <div className="w-64 bg-[#111615] border-l border-y border-[#D4AF37]/40 rounded-bl-2xl p-4 shadow-2xl">
          <div className="flex items-center justify-between text-xs text-[#9FB3AC] mb-1.5">
            <span>Counter Calculator</span>
            <span className="text-[#D4AF37] font-mono">INR (₹)</span>
          </div>
          <div className="bg-[#0B1F19] border border-[#D4AF37]/30 rounded-xl px-3 py-2.5 text-right font-mono text-xl text-[#F7F3EB] mb-3 overflow-x-auto">
            {display}
          </div>
          <div className="grid grid-cols-4 gap-2">
            {buttons.slice(0, 12).map((btn) => (
              <button
                type="button"
                key={btn}
                onClick={() => pressKey(btn)}
                className={`py-2.5 rounded-lg text-sm font-bold cursor-pointer transition ${
                  ["÷", "×", "-", "+"].includes(btn)
                    ? "bg-[#19332A] text-[#D4AF37] hover:bg-[#224438]"
                    : btn === "C" || btn === "⌫"
                    ? "bg-[#281919] text-red-300 hover:bg-[#382121]"
                    : "bg-[#152822] text-[#F7F3EB] hover:bg-[#1e3830]"
                }`}
              >
                {btn}
              </button>
            ))}
            <button
              type="button"
              onClick={() => pressKey("1")}
              className="py-2.5 rounded-lg bg-[#152822] hover:bg-[#1e3830] text-sm font-bold cursor-pointer"
            >
              1
            </button>
            <button
              type="button"
              onClick={() => pressKey("2")}
              className="py-2.5 rounded-lg bg-[#152822] hover:bg-[#1e3830] text-sm font-bold cursor-pointer"
            >
              2
            </button>
            <button
              type="button"
              onClick={() => pressKey("3")}
              className="py-2.5 rounded-lg bg-[#152822] hover:bg-[#1e3830] text-sm font-bold cursor-pointer"
            >
              3
            </button>
            <button
              type="button"
              onClick={() => pressKey("=")}
              className="row-span-2 py-2.5 rounded-lg bg-[#D4AF37] text-[#0B1F19] text-lg font-extrabold hover:brightness-110 cursor-pointer"
            >
              =
            </button>
            <button
              type="button"
              onClick={() => pressKey("0")}
              className="col-span-2 py-2.5 rounded-lg bg-[#152822] hover:bg-[#1e3830] text-sm font-bold cursor-pointer"
            >
              0
            </button>
            <button
              type="button"
              onClick={() => pressKey(".")}
              className="py-2.5 rounded-lg bg-[#152822] hover:bg-[#1e3830] text-sm font-bold cursor-pointer"
            >
              .
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}